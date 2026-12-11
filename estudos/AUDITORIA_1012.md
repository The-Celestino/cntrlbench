# Auditoria de integração — 10/12/2026

Branch: revisao/mpc-integrado-1012.

## Resultados observados nesta revisão

- Inspeção estrutural dos dez notebooks clássicos; nenhuma saída de erro gravada encontrada no estado inicial.
- 23 páginas HTML de assuntos: nenhum caminho local inexistente nos atributos src/href inspecionados; todas as tags img identificadas possuem alt.
- 13 notebooks locais comparados com as cópias web: identidade de blob confirmada.
- Novo MPC integrado: 72 células, 29 de código, seis partes; cinco notebooks anteriores preservados.
- Ensaio incremental independente executado com NumPy/SciPy: 30 comparações de previsão vs. recorrência e cinco cenários de sensibilidade com comandos limitados, todos passaram nos testes implementados.
- Novas células de cascata e seletivo: acrescentadas, execução integral pendente.
- Referências bibliográficas confirmadas quanto à existência e pertinência temática: tanque cônico (10.3390/pr9050735), Wood–Berry (1973), soft sensor (10.3390/s23021019), módulo de nível (10.22409/engevista.v18i2.728) e livro de Rawlings, Mayne e Diehl.
- Arquivos originais e créditos formais preservados; LQR não alterado diretamente.

## Pendências bloqueantes para publicação

1. Executar todos os notebooks em kernels limpos com as dependências declaradas; repetir no Colab real, inclusive widgets.
2. Conferir integralmente as fórmulas, unidades, parâmetros, licenças e figuras com os artigos de origem. A checagem de caminhos não substitui inspeção visual.
3. Investigar o coeficiente térmico de 22.570 kJ/kg no tanque aquecido, que difere por fator de dez do calor latente de vaporização da água a 100 °C. Preservado nesta revisão para evitar alterar resultados sem rastreabilidade.
4. Regenerar os pacotes ZIP de notebooks e do instalador Windows depois dos testes; testar a interface local e os downloads.
5. Verificar e integrar alterações concorrentes antes de qualquer merge para main.

## Como executar a auditoria

Na raiz do repositório, instale requirements.txt e nbclient/nbformat. Execute `python estudos/qa_notebooks.py --execute --skip-install --report qa.json`. Para verificar apenas sintaxe e estrutura, omita --execute. O relatório separa resultados estáticos e execução; não transforma arquivos não executados em aprovações. Os notebooks são executados em diretórios temporários independentes e não sobrescrevem os originais. Falhas de portabilidade e dependências também devem ser investigadas.
