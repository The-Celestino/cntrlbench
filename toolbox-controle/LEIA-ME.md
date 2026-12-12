# CntrlBench — Ferramentas para Controle

Aplicativo local com interface no navegador. Use **Converter MATLAB** para processar uma fonte ou um pacote da disciplina e receber código Python, relatório de cobertura e dependências. As ferramentas numéricas permitem ajustar parâmetros, interagir com curvas e baixar CSV e JSON dos ensaios.

**Créditos.** Desenvolvida no componente ENGF96 - Controle Avançado e Multivariável por Breno Conceição, Maurício Vicente e Rafael Araújo, sob orientação de Márcio Martins e Fernando Calhau.

## Abrir no Windows

1. Extraia todo o ZIP de distribuição para uma pasta gravável.
2. Na pasta extraída, abra `1 - Abrir CntrlBench.cmd`. O iniciador reutiliza Python 3.11, 3.12 ou 3.13 quando disponível. No Windows x64, se faltar uma versão compatível, usa o instalador oficial incluído no ZIP e instala para a conta atual, sem alterar o PATH. A primeira execução precisa de internet para baixar as dependências e preparar o ambiente virtual `.venv`.
3. Para abrir no navegador, execute `"1 - Abrir CntrlBench.cmd" /classico` no Prompt de Comando e use o endereço exibido. Para escolher outra porta, use `--porta 8766`. No modo clássico, pressione Ctrl+C para encerrar.
4. Para ler RARs, use um leitor compatível. A Toolbox procura o UnRAR do WinRAR na instalação padrão do Windows ou um leitor disponível no PATH. O inventário explica a limitação quando o leitor não estiver disponível.

Os registros de preparo e do launcher ficam em `%LOCALAPPDATA%\CntrlBench`. O pacote inclui o instalador x64 do [Python 3.13.17](https://www.python.org/downloads/release/python-31317/), conferido pelo manifesto SHA-256 do repositório.

Em outro sistema operacional, ou para escolher uma porta diferente:

```text
python -m pip install -r requirements.txt
python servidor.py --porta 8765
```

Depois de instaladas as dependências, o motor e os gráficos funcionam no computador. A aplicação escuta no endereço de loopback. A interface lê os materiais selecionados pelo usuário, e o Maker mantém seu projeto mais recente no armazenamento local do navegador. A inspeção e a tradução de arquivos MATLAB são estáticas. Os comandos `.m`, os callbacks e os blocos Simulink do arquivo recebido ficam inativos durante a conversão.

## Percurso recomendado

1. Abra **Inventariar projeto** e selecione o ZIP. Filtre por MATLAB, Simulink, dependências ou estado.
2. Abra **Converter MATLAB**, processe o mesmo ZIP e baixe o projeto gerado. O `relatorio.json` associa cada fonte à sua saída Python, detalha dependências e explica bloqueios.
3. Abra **Controle preditivo MPC** para o laboratório do tanque aquecido e **Controle LQR** para o laboratório do pêndulo invertido. No cenário padrão do notebook do MPC, o IAE térmico entre 80 e 100 min foi 66,24 °C·min no MPC posicional, 0,462 °C·min no IMPC e 0,042 °C·min no MPC-FF.
4. Em **Controle LQI**, abra o painel adicional de varredura do circuito RLC. Explore tensão, ação de controle e erro para três resistências com o mesmo ganho.
5. No **Maker**, selecione e mova blocos, edite nomes, conecte sinais e exporte SVG, PNG ou o JSON editável.

### Abrir e testar o código Python

Depois de converter um projeto, escolha **Abrir no Editor Python**. Você também pode abrir um `.py` ou um ZIP com fontes Python. Selecione e edite o arquivo, confirme a execução se confiar no código e confira a saída, os gráficos e os erros com indicação de linha. Baixe o arquivo editado para guardá-lo. A execução local leva até 40 arquivos de dados do ZIP, com limite total de 4 MiB. Para projetos com dados excedentes ou requisitos próprios, use a pasta extraída.

### Ensaios de controle de processos

No menu **Controle de processos**, abra **Controle de faixa dividida**. Ajuste os parâmetros e clique em **Simular**. Use **Reproduzir** ou a barra de tempo para percorrer as curvas. O CSV contém os pontos calculados. O JSON também guarda os parâmetros e as métricas.

- **Controle em cascata** abre o laboratório do notebook de cascata: varie os blocos da planta, o modelo de projeto, os controladores, a referência e os distúrbios, e compare a cascata com a malha simples.
- O ensaio **Controle seletivo** mostra a proteção com um atuador compartilhado (override).
- **Faixa dividida** mostra a passagem entre aquecimento e resfriamento e o efeito de uma referência que excede a capacidade do atuador.

### Plantas da PROTEC

Em **Modelos e análise**, abra **Reator contínuo da PROTEC** ou **Trocador de calor da PROTEC**. Ajuste o degrau, execute o ensaio e use **Reproduzir** para acompanhar as curvas no tempo. Os parâmetros das equações vêm das S-functions das áreas 400 e 200. Os dois ensaios simulam as unidades isoladas em malha aberta e partem de equilíbrios calculados em Python. O [notebook e o mapa de cobertura](https://the-celestino.github.io/cntrlbench/plantas.html) mostram as hipóteses, os dados de entrada e as verificações.

### Padrão das páginas de ensaio

1. Apresente o problema industrial, a variável controlada e quando usar a estratégia.
2. Mostre o caminho dos sinais, as realimentações e o ponto de entrada da perturbação.
3. Declare o modelo, as hipóteses, as unidades, as condições iniciais e o passo de cálculo. Inclua as equações e um trecho comentado do código que executa o ensaio.
4. Registre um caso de referência com parâmetros e resultados reproduzíveis. Nos exemplos convertidos, identifique a fonte MATLAB e as bibliotecas Python equivalentes.
5. Ofereça parâmetros efetivos, curvas com unidades e exportação de dados. Indique quais curvas comparar e o que os indicadores medem.
6. Registre as limitações e os testes. Informe separadamente se o Python compilou, se executou e se reproduziu as saídas MATLAB para as mesmas entradas e tolerâncias. Quando não houver execução MATLAB de referência, indique quais verificações em Python foram possíveis.

## O que está neste pacote

| Área | Ferramentas e casos |
| --- | --- |
| Entrada | Inventário de ZIP/RAR aninhado, inspeção de MDL/SLX e tradução de fontes MATLAB |
| Controle de processos | Cascata, feedforward, preditor de Smith, faixa dividida, seletivo, identificação de primeira ordem e modelagem do tanque cônico |
| Controle moderno | Alocação de polos, observador de estados, LQR no pêndulo invertido, LQI, MPC multivariável e comparação de robustez |
| Diagramas | Edição visual, conexões, importação de JSON e exportação PNG, SVG e JSON |
| Estudos | Conversões manuais de referência, gráficos interativos, testes numéricos e notebook para Jupyter/Colab |

**Implementações e modelos.** Os ensaios de cascata, feedforward, Smith, identificação, faixa dividida e seletivo são didáticos. O ensaio de alocação de polos usa as matrizes de aula. Também há conversões manuais dos três exercícios de polos em `piloto/polos`, do RLC com LQI em `piloto` e do tanque LQR discreto em `mpc`. O laboratório de MPC refaz o notebook do tanque aquecido da disciplina (MPC posicional, IMPC e MPC-FF pelas matrizes de predição, com o QP resolvido pelo método dual de Goldfarb e Idnani); o código Python do ensaio anterior continua em `mpc`. A modelagem parametrizada do tanque cônico é um ponto de partida de simulação. Um gêmeo digital exige medições, calibração e acompanhamento da planta.

**Equivalência.** Os ensaios com referências em Python conferem forma, resposta ou cálculo por caminhos independentes. Para afirmar equivalência com uma execução original, use traços exportados do MATLAB ou Simulink com as mesmas entradas e condições, em uma tolerância acordada. O conversor também pode gerar um ensaio Python para diagramas Simulink com estrutura reconhecida. O [caso de identificação de sistemas](ensaios/identificacao/LEIA-ME.md) detalha essa cobertura e como compará-la com o MATLAB.

**Limites de entrada.** A interface aceita até 32 MiB por envio. Cada entrada extraída também tem limite de 32 MiB, com orçamento acumulado de leitura de 128 MiB, até três níveis de compactados internos e até 2.500 entradas por contêiner, sujeito ao orçamento do inventário. Arquivos protegidos por senha ou ilegíveis ficam acompanhados de um diagnóstico. O inventário reconhece `.mlx`, `.mat`, MEX, código `.p` e outros auxiliares. O tradutor gera Python para o subconjunto MATLAB suportado em fontes `.m`.

## Cobertura no acervo fornecido

Na auditoria inicial, antes da ampliação do conversor de identificação, a varredura abriu o ZIP principal, outros 11 ZIPs e seis RARs. Ao todo foram 120 registros, com 36 fontes MATLAB e 27 diagramas Simulink. O conversor gerou 32 módulos Python compiláveis. Na conferência local, 14 scripts executaram, 17 módulos de função foram importados e sete dessas funções também passaram em verificações de valores. O script `sim_simb.m` gerou código, mas falhou ao pedir coeficientes SISO com `tfdata(..., 'v')` para uma planta MIMO.

Quatro fontes receberam diagnóstico de bloqueio. São o script de identificação dependente de sinais do Simulink e da System Identification Toolbox, duas cópias da inicialização PROTEC que exigem carga de workspace e structs e um script de configuração que depende de recursos da MPC Toolbox. O guia e o relatório registram essas condições para orientar os próximos portes.

Na execução mais recente sobre o ZIP completo, foram geradas traduções para 33 das 36 fontes MATLAB. Entre os 14 diagramas selecionados para conversão, um gerou um ensaio Python e 13 receberam diagnósticos por bloco ou dependência. O total inclui alguns arquivos de compatibilidade para os quais o contêiner não tem um original no mesmo caminho. O resultado indica geração de código. As verificações dos modelos isolados estão na [página das plantas](https://the-celestino.github.io/cntrlbench/plantas.html#verificacao).

## Executar o motor por terminal

```text
python toolbox.py inventariar "caminho/materias disciplina.zip"
python toolbox.py projeto "caminho/materias disciplina.zip" --saida "projeto-python.zip"
python toolbox.py converter "caminho/inicializacao_RC.m"
```

No ZIP convertido, veja `relatorio.json` para achar o módulo de entrada. Cada pacote gerado declara seus próprios requisitos. Leia as hipóteses e o estado no relatório antes de usar um resultado em outra etapa.

## Notebook e barema

Abra `Estudos-ENGF96.ipynb` nesta pasta ou no Colab. No Colab, a primeira célula pede o ZIP de distribuição da Toolbox. O caderno documenta o modelo, os cenários, as unidades, as limitações e as verificações. Os gráficos em Plotly permitem explorar séries e pontos sobre a trajetória.

O barema da folha **Itens de avaliação da toolbox** atribui peso 1 à linguagem e peso 1 à nomenclatura, citações, figuras, tabelas, equações e notação. Abrangência/profundidade, complexidade dos casos, exatidão dos métodos e robustez dos resultados têm peso 2 cada. O caderno cobre os estudos implementados e explicita as evidências e limites de validação.

## Referências

- ENGF96, ementa, partes I–IV, descrição da planta PROTEC e plano de aulas. Materiais fornecidos com a disciplina.
- [MathWorks · precedência dos operadores MATLAB](https://www.mathworks.com/help/matlab/matlab_prog/operator-precedence.html)
- [Python Control Systems Library · espaço de estados](https://python-control.readthedocs.io/en/latest/generated/control.ss.html)
- [Python Control Systems Library · funções de transferência](https://python-control.readthedocs.io/en/latest/generated/control.tf.html)

### Controle multivariável

Em **Controle de processos → Controle multivariável**, compare PI descentralizado e PI com desacoplamento estático na coluna piloto de destilação binária metanol–água, estudada por Wood e Berry (1973). Varie λ, cenário, amplitude, mismatch, ruído e saturação. [Estudo e notebook](https://the-celestino.github.io/cntrlbench/assuntos/multivariavel.html) · [Artigo](https://doi.org/10.1016/0009-2509(73)80025-9). A ferramenta de robustez do tanque continua disponível. O [notebook completo local](notebooks/multivariavel.ipynb) acompanha a Toolbox e pode ser aberto sem depender do Colab.


## Notebooks offline

Os cadernos de estratégias clássicas, projeto em espaço de estados, otimização, MPC e estudos complementares estão em `notebooks/`. Para executá-los em ambiente separado da aplicação, abra um terminal na pasta da toolbox:

```powershell
py -m venv .venv-notebooks
.\.venv-notebooks\Scripts\python.exe -m pip install -r requirements-notebooks.txt
.\.venv-notebooks\Scripts\python.exe -m notebook notebooks
```

Execute cada caderno em uma sessão independente. Os arquivos CSV gerados pertencem ao respectivo ensaio. A instalação de dependências requer acesso à internet; os cadernos podem ser executados offline após a instalação quando seus dados são gerados localmente.
