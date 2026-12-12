# Verificações complementares de 12/12/2026

Revisão da `main` em `42e53b9f9afe78ff48c30c6cd0b08f01e1ae45e5`. Estas verificações complementam `mpc-csth.md`; não substituem os testes locais e no Windows já registrados ali.

## Colab autenticado

Os dois notebooks foram abertos diretamente do GitHub no Google Colab, em sessão autenticada, e executados com **Executar tudo** em ambientes Python 3 novos do Google Compute Engine. Nenhuma célula apresentou erro.

- [`mpc-csth.ipynb`](../../docs/downloads/notebooks/mpc-csth.ipynb): 4/4 células de código concluídas. Os três IAE térmicos exibidos foram 47,63, 47,59 e 74,76 mA·s. A execução cobre os cenários de 60 s/0,55 mA, 120 s/0,55 mA e 120 s/0,22 mA.
- [`mpc-integrado.ipynb`](../../docs/downloads/notebooks/mpc-integrado.ipynb): 10/10 células de código concluídas. Entre as saídas conferidas: equilíbrio físico de 40,53995215 °C com 2.257 kJ/kg; alvo legado de 45,39952153 °C com 22.570 kJ/kg; IAE térmico linear/não linear/eficiência −20% de 0,1334/0,2243/1,6776 °C·min; referência térmica inviável com erro final de 6,854 °C e integral limitada. No cenário afastado sem ruído, a maior diferença de temperatura entre plantas foi 0,505765 °C; no próximo, 0,001096 °C.

Os gráficos e resultados textuais foram produzidos no Colab. Isso comprova execução nessa sessão, não paridade com MATLAB/Simulink nem instalação em Windows sem Python.

O notebook [`adaptativo.ipynb`](../../docs/downloads/notebooks/adaptativo.ipynb) também executou suas 7 células de código no Colab. O painel exibiu os seis controles de λ, descarga, ruído, viés, vazão máxima e carga, além da tabela e dos gráficos. A automação não conseguiu atuar no slider dentro da moldura de saída do Colab; por isso, a resposta a uma mudança manual do widget **não foi homologada**.

As tabelas recém-executadas mostraram uma contradição com a conclusão anterior do caderno. No ensaio nominal (λ = 25 s), o escalonamento diminuiu a variação total da vazão de 1429,6 para 840,6 cm³/s e a saturação de 41 para 27 s, porém elevou o IAE de 3904,2 para 5069,3 cm·s. No cenário adverso, o IAE subiu de 4530,4 para 4953,8 cm·s, enquanto a saturação caiu de 69 para 58 s. A conclusão e a apresentação da varredura foram corrigidas nas três cópias do notebook para explicitar esse compromisso. Apenas texto mudou; o código e as saídas numéricas foram preservados. Os dois ZIPs foram reconstruídos e a auditoria confirmou JSON válido, cópias byte a byte iguais e integridade dos 28 notebooks e 144 arquivos da Toolbox.

## Windows sem Python

O VirtualBox está instalado, mas `VBoxManage list vms` não encontrou máquinas virtuais configuradas. Não foi montado um Windows descartável nem alterado o Python do computador. Portanto, **a instalação em Windows sem Python continua sem teste de ponta a ponta**.

Inspeção do ZIP publicado no repositório: ele contém `1 - Abrir CntrlBench.cmd`, `toolbox-controle/Abrir-Toolbox.cmd`, o manifesto SHA-256 e `instaladores/python-3.13.17-amd64.exe` (29.941.280 bytes). O SHA-256 do instalador dentro do ZIP é `5da012101ba2e17113a9a1cd901e9ce1441086f2b7ecb5de06ec94163899a190`, igual ao manifesto. O iniciador verifica Python 3.11–3.13; se não houver, verifica o instalador incluído e tenta instalá-lo apenas na conta atual. Essa inspeção confirma o empacotamento e a lógica do iniciador, mas não prova que a instalação termine em uma máquina limpa ou sem rede para as dependências.

## Referência MATLAB/Simulink

Não foi localizado executável MATLAB na instalação ou no caminho do PC. Os modelos `.mdl` originais permanecem no acervo, porém não foi encontrada nesta verificação uma trajetória de saída MATLAB do tanque com as mesmas entradas e condições iniciais do ensaio Python. Assim, **nenhuma equivalência de trajetória MATLAB–Python foi declarada**. A validação numérica nesta rodada limita-se aos cenários Python executados no Colab e às checagens independentes já documentadas em `mpc-csth.md`.
