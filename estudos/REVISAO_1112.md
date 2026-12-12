# Revisão de estudos e distribuições — 11/12/2026

Branch `revisao/estudos-e-validacao-1112`, [PR #6](https://github.com/The-Celestino/cntrlbench/pull/6), baseada na main `a2525ef`. O PR permanece em rascunho. Nenhuma alteração foi mesclada na main. O LQR do pêndulo, seu laboratório e o LQI/RLC foram preservados. A branch paralela de revisão avançou para `1dbb261`; não foi mesclada nesta rodada.

## Lotes salvos

- `f5330b9`: cadernos de projeto em estados e otimização estacionária, READMEs e cópias distribuídas. Dois kernels limpos concluídos antes do commit.
- `d4ef9af`: páginas, catálogo e interface local dos dois estudos. Duas páginas e dois tamanhos de tela conferidos; enlaces dos notebooks integrados corrigidos no gerador.
- `6509265`: MPC com estado inicial comum e comparações próximo/afastado, linear/não linear, com e sem a mesma realização do ruído. Executado integralmente e saídas gravadas.
- `19fce49`: remove o carregamento automático do PDF externo em Restrições. O link, a legenda e os créditos continuam disponíveis. Conferido sem download ao abrir.
- `0cc9d54`: primeira distribuição conferida. O lote final atualiza os ZIPs novamente após `3f5c19e`, que eliminou a ambiguidade do separador de milhares na saída do MPC.

## Resultados e alcance

**Projeto em estados.** Parâmetros iniciais agrupados, condições de controlabilidade/observabilidade, Ackermann e integração explícitos, conferências independentes, limites de atuação e notas “Como ler”. A planta física do servo é o carro com pêndulo ideal; o regulador de terceira ordem permanece um exemplo matemático. O cenário nominal verifica K = [−0,9; −3,75; −3,4]. O notebook tem 31 células, 14 de código. Isso não é uma nova comparação com execução MATLAB.

**Otimização.** Balanços da mistura e interseção das restrições conferidos com HiGHS. Dados didáticos, identificados como hipóteses. Ótimos nominal 55/45 kg/h e R$ 38,00/h; robusto 53,5714/46,4286 kg/h e R$ 38,5714/h. Capacidade de A em 39 kg/h torna o problema inviável. O complemento do pêndulo conserva a verificação independente do equilíbrio.

**MPC.** Os balanços reproduziram 40,539952 °C com 2257 kJ/kg e 45,399522 °C com 22570 kJ/kg. Alcançar o alvo legado com o parâmetro físico exigiria 100 kg/min, acima de 80 kg/min. A ação integral recupera erro pequeno nos cenários factíveis de eficiência 100% e 80%; a referência inviável mantém erro térmico de 6,854 °C com integral limitada. O congelamento conjunto da integral na saturação é conservador; estes ensaios não são uma garantia geral de estabilidade ou robustez.

No novo par sem ruído, a diferença térmica máxima entre plantas foi 0,001096 °C no cenário próximo e 0,505765 °C no afastado. Com ruído compartilhado, 0,001147 °C e 0,505061 °C. Condições iniciais, controlador, referências, carga e limites iguais dentro de cada par. São simulações numéricas, sem validação experimental ou nova execução MATLAB.

## Evidências executadas

- O log anterior `qa-1112-notebooks.log` concluiu os 27 cadernos publicados na etapa inicial. Após as mudanças, Projeto em estados, Otimização estacionária e MPC integrado foram reexecutados em kernels novos e diretórios temporários vazios. Não confundir essa execução Jupyter local com Colab real.
- `qa-1112-estudos-checkpoint.txt` e `qa-1112-mpc-resultados.txt` documentam as execuções direcionadas. O aviso de encerramento do ZeroMQ no Windows não impediu a conclusão das células; saída final do processo foi zero.
- 13 testes do núcleo MPC/tanque/LQR térmico passaram. Comando: `python -m unittest mpc.teste_mpc mpc.teste_tanque_disciplina mpc.teste_lqr_disciplina -v`, na pasta `toolbox-controle`.
- Suíte `ensaios`: 103 testes executados, 3 falhas, 1 erro de dependência e 5 ignorados por ausência de referência MATLAB. Após instalar pandas na faixa do repositório e Jinja2 no ambiente de teste, os 4 testes de `teste_lqr.py` passaram, sem editar LQR. A suíte completa não foi repetida após essa correção de ambiente.
- Em Node 20.12, os testes que importam ES modules exigiram `NODE_OPTIONS=--experimental-default-type=module`. Uma execução intermediária sem isso e com dependências incompletas não deve ser usada para avaliar o produto.
- Site: alocação de polos e otimização em 1440 e 390 px, sem transbordamento horizontal, imagens quebradas ou exceções JavaScript. Mistura nominal e inviável verificadas na interface. Figura de otimização e gráfico novo do MPC inspecionados visualmente.
- Windows: ZIP extraído em pasta nova com espaços; `1 - Abrir CntrlBench.cmd /classico --porta 49731 --sem-navegador` criou a `.venv`, instalou dependências e abriu o servidor. Os dois laboratórios funcionaram em 1440 e 390 px. Servo com os parâmetros padrão da interface terminou em aproximadamente 1 m, pico 27,1018 N. Download local do notebook funcionou. O Python 3.13 já existia no computador; não foi repetida a instalação do Python em uma máquina limpa, nem homologada a janela nativa nesta rodada.
- Dois ZIPs íntegros; 27 notebooks; os 140 arquivos rastreados da toolbox correspondem à fonte usada no empacotamento. Os hashes finais estão em `evidencias-1112/pacotes.json`. O smoke test Windows precedeu apenas a correção de formatação numérica de `3f5c19e`; o código do aplicativo não mudou depois dele.
- Colab real abriu o notebook da revisão. “Executar tudo” exibiu “É necessário fazer login no Google”. Execução na nuvem e widgets nessa sessão continuam pendentes. A tentativa de ativar o Opera autenticado falhou na ferramenta de automação.

## Falhas preservadas para diagnóstico

| Teste | Gravado | Recalculado | Tolerância atual |
|---|---:|---:|---:|
| Cascata: FIT de validação | 92,359285 | 91,960689 | 0,1 |
| Seletivo: constante reduzida | 49,499079 | 50,003577 | 0,05 |
| Smith: atraso estimado | 23,698650 | 23,573722 | 0,05 |

Os notebooks, geradores, dados de laboratório e testes desses três assuntos não foram alterados em relação à base. A mudança de ambiente também alterou os valores recalculados: há sensibilidade da identificação numérica, ainda sem causa isolada. Não foram aumentadas tolerâncias nem regeneradas essas referências para ocultar a divergência. Investigar versões NumPy/SciPy, sementes, dados e convergência do otimizador antes de liberar a homologação geral.

## Fontes verificadas

- Åström e Murray, *Feedback Systems*: [página dos autores e texto integral](https://fbsbook.org/), fundamentos de realimentação e observação.
- Boyd e Vandenberghe, *Convex Optimization*, §§ 4.3–4.4: [texto autorizado pela editora](https://web.stanford.edu/~boyd/cvxbook/).
- Rawlings, Mayne e Diehl, *Model Predictive Control*, 2ª edição, 7ª impressão, §§ 1.5 e 5.5: [PDF dos autores](https://sites.engineering.ucsb.edu/~jbraw/mpc/MPC-book-2nd-edition-7th-printing.pdf). A referência de offset-free MPC não transforma o integrador deste caderno em um estimador de perturbações.
- IAPWS R7-97(2012): [documento oficial](https://iapws.org/technical-guidance/release/IF97-Rev). O parâmetro legado permanece identificado e separado da propriedade física aproximada.

## Retomada sem perder trabalho

O worktree `revisao-1112/cntrlbench` mantém as diferenças não aprovadas da regeneração geral. Elas ficaram fora dos commits e dos pacotes. Uma cópia adicional está em `pre/work/checkpoint-1112-gerador/alteracoes-pendentes.patch`, junto das versões anteriores de páginas e do ZIP intermediário. Nenhum reset ou force-push foi usado.

Arquivos ainda com diferenças locais:

- `docs/assuntos/adaptativo.html`
- `docs/assuntos/figuras/multivariavel-regimes.png`
- `docs/assuntos/figuras/restricoes-retomada.png`
- `docs/assuntos/inferencial.html`
- `docs/assuntos/mpc-visao-geral.html`
- `docs/assuntos/multivariavel.html`
- `docs/assuntos/observadores.html`
- `docs/assuntos/servomecanismo.html`
- `docs/downloads/notebooks/mpc-visao-geral.ipynb`
- `docs/downloads/notebooks/multivariavel.ipynb`
- `docs/indice-busca.json`
- `toolbox-controle/notebooks/mpc-visao-geral.ipynb`
- `toolbox-controle/notebooks/multivariavel.ipynb`

Essas diferenças incluem reversão de texto editorial já existente e atualização de saídas/metadados. Revisar cada uma antes de integrar. Não rodar novamente o gerador global sobre essas diferenças sem preservar as versões. Os pacotes foram construídos no worktree isolado `pacotes-1112/cntrlbench`, a partir dos arquivos aprovados, com a cópia final do MPC sincronizada.

Para repetir os testes, instalar primeiro `requirements.txt`, `toolbox-controle/requirements.txt`, `nbclient`, `nbformat` e `ipykernel`, em um ambiente dedicado. Usar `estudos/auditar_notebooks.py --notebooks projeto-estados otimizacao-estacionaria mpc-integrado` e `--somente-pacotes` em um checkout limpo desta revisão. No worktree com diferenças pendentes, a verificação de paridade pode acusar os notebooks antigos regenerados localmente.

Próxima revisão: resolver as três divergências de identificação, executar Colab autenticado com widgets, revisar as diferenças de geração pendentes e conferir o restante da interface nativa Windows. A main e o GitHub Pages de produção permanecem na versão anterior.

## Continuação: identificação numérica estabilizada (11/12)

O diagnóstico `57a27fd` comparou os notebooks da base `a2525ef` com a revisão, com CSVs e sementes iguais. Os hashes dos dados coincidem em todos os ensaios. A Jacobiana por diferenças finitas com passo automático mostrou sensibilidade ao arredondamento na discretização/filtro de modelos com polos lentos, incluindo ajustes que paravam com custo maior. A revisão usa `jac='3-point', diff_step=1e-3` nas três identificações. Não foram alterados modelos físicos, dados, sementes, critérios de escolha ou tolerâncias dos testes.

A conferência foi repetida com NumPy 2.4.6/SciPy 1.17.1 e NumPy 2.2.6/SciPy 1.13.0. Reduzir o passo para 5e-4 altera o FIT de validação em, no máximo, 0,00175 ponto percentual nos candidatos examinados. Isso sustenta a estabilidade local desta configuração, não unicidade dos parâmetros nem compatibilidade universal. No Smith, duas partidas são construídas a partir dos modelos de ordem inferior já ajustados; por isso seus números mudam junto com o ajuste anterior, mantendo a mesma regra de inicialização.

Resultados e parâmetros completos: `evidencias-1112/identificacao-central.json`. No canal primário de Cascata, o FIT de validação do P2D passou de 84,144% para 97,106%, e o critério de parcimônia agora seleciona P2D. O secundário mantém P1D. O README foi atualizado; o painel continua iniciando com P1D como comparação editável. Nenhuma mudança de layout na página de Cascata.

Os três notebooks foram reexecutados integralmente em kernels limpos e sincronizados com as cópias de download e da toolbox. As referências JavaScript foram recalculadas após o diagnóstico. Os 14 testes direcionados passaram no ambiente SciPy 1.13, incluindo paridade numérica, simulação JavaScript e igualdade entre site e toolbox (`paridade-scipy113.txt`). No ambiente SciPy 1.17, a primeira rodada passou nas comparações numéricas, mas detectou que a cópia de Cascata para o site ainda estava em andamento; após a cópia, esse teste isolado passou. A suíte ampla subsequente deve confirmar o lote completo sem geração concorrente.

Referência do método: documentação oficial de [`scipy.optimize.least_squares`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.least_squares.html), argumentos `jac` e `diff_step`. Esta conferência compara Python e JavaScript; não constitui equivalência com execução MATLAB.

## Preservação editorial do gerador

As 13 diferenças locais de geração foram examinadas individualmente. O índice de busca ganhou uma descrição específica da coluna de destilação e foi aproveitado. Nas demais 12, foram mantidas as versões já aprovadas: seis páginas com mudanças de ordem/reversões editoriais; duas figuras com pixels idênticos; e quatro cópias de notebooks que removiam a ressalva térmica do MPC ou acrescentavam referências fora do fluxo canônico. As versões geradas estão arquivadas, sem perda, em `pre/work/checkpoint-1112-gerador/revisao-individual`, com manifesto de hashes.

A fonte do gerador agora preserva notas técnicas nas células de referências, acrescenta somente links ausentes, distingue o acesso ao MPC integrado e mantém os textos revisados de observadores/servomecanismo. Quatro testes em `estudos/teste_publicacao.py` passaram. Não foi executada outra geração global sobre as páginas; adaptações de composição em Adaptativo/Inferencial/Multivariável ainda exigem revisão visual antes de qualquer regeneração ampla. A procedência bibliográfica continua no catálogo e nos créditos.

Os notebooks reexecutados foram normalizados para LF, sem alterar células ou resultados, para evitar um diff artificial de todas as linhas no Windows.
