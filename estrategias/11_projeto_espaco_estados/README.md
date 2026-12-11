# Projeto em espaço de estados — alocação, observador e servo

Notebook integrado de projeto em espaço de estados, com rastreabilidade aos arquivos MATLAB de referência: al_polos_regulador.m, al_polos_estimador.m e al_polo_servo.m. Os resultados são simulações, não dados experimentais. Implementação própria de Ackermann e RK4; SciPy apenas para validação. O pêndulo conserva as matrizes e parâmetros do modelo de referência.

- [Notebook](toolbox.ipynb) · [Colab](https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/projeto-estados.ipynb)
- [Página e laboratório](https://the-celestino.github.io/cntrlbench/assuntos/alocacao-polos.html)
- [Implementações anteriores](../../toolbox-controle/piloto/polos)
- [Feedback Systems (texto aberto)](https://fbsbook.org/)

O regulador original acumula t(i) a cada iteração; preservamos o ensaio de reprodução e corrigimos a simulação física. O estimador original não usa y da planta no laço; o observador explícito usa a inovação medida. Nenhuma modificação ao LQR/LQI.
