# Projeto em espaço de estados — alocação, observador e servo

Notebook integrado baseado em **ENGF96 Parte IV, slides 4–14**, e nos arquivos MATLAB do professor: al_polos_regulador.m, al_polos_estimador.m e al_polo_servo.m. Os exemplos de aula não são dados experimentais. Implementação própria de Ackermann e RK4; SciPy apenas para validação. O pêndulo conserva as matrizes e parâmetros de aula.

- [Notebook](toolbox.ipynb) · [Colab](https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/projeto-estados.ipynb)
- [Página e laboratório](https://the-celestino.github.io/cntrlbench/assuntos/alocacao-polos.html)
- [Portes anteriores da disciplina](../../toolbox-controle/piloto/polos)
- [Feedback Systems (texto aberto)](https://fbsbook.org/)

O regulador original acumula t(i) a cada iteração; preservamos o ensaio de reprodução e corrigimos a simulação física. O estimador original não usa y da planta no laço; o observador explícito usa a inovação medida. Nenhuma modificação ao LQR/LQI.
