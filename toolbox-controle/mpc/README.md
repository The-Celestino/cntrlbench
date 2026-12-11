# MPC linear discreto

Ferramenta didática de horizonte móvel. O caso de ensaio é um tanque térmico sintético, linearizado em torno de 30 °C. A planta tem um estado, a saída é a temperatura e o atuador recebe uma fração de potência entre zero e um.

Execute na pasta deste módulo com Python, NumPy e SciPy instalados.

```text
python tanque.py
python tanque.py --csv ensaio.csv
python -m unittest teste_mpc
```

O modelo é x[k+1] = A x[k] + B u[k] e y[k] = C x[k]. A função usa o estado atual para prever y[k+1] até y[k+N]. A solução minimiza a soma dos erros quadráticos de seguimento e das variações quadráticas do comando, ponderadas por um parâmetro. A primeira variação usa o comando aplicado no passo anterior. O limite de atuação é imposto em todos os passos previstos.

A matriz de previsão, o objetivo e o ciclo de horizonte móvel são próprios deste módulo. O SciPy resolve o problema genérico de mínimos quadrados com limites. O algoritmo pressupõe uma entrada e uma saída, estados conhecidos, modelo linear discreto e ausência de transmissão direta. As restrições atuais são os limites do atuador. O caso sintético tem testes de previsão, saturação e seguimento e ainda aguarda comparação com uma referência da disciplina.

## Caso da disciplina com e sem feedforward

O módulo `tanque_disciplina.py` usa os balanços de massa e de energia, parâmetros e condições iniciais de `tanque.m` e `matrizes_jacob.m`, e o cenário de `sim_tanque_MPC.mdl`, do ZIP fornecido. O tanque simulado tem nível e temperatura como estados, vazão de alimentação e de vapor como entradas manipuladas e temperatura de alimentação como perturbação. A simulação padrão tem 100 minutos, amostragem de 0,1 min, horizonte de previsão 15 e horizonte de controle 2. A referência de nível aumenta em 20% em 10 min. A referência térmica sobe em 30% em 50 min. Em 80 min, a temperatura de alimentação sobe de 40 para 48 °C.

A simulação usa a planta não linear. O preditor vem da Jacobiana no ponto de equilíbrio exato e de uma discretização por retenção de ordem zero. As referências e perturbações são mantidas em seus valores correntes ao longo do horizonte, sem antecipar os degraus futuros. O MPC com feedforward recebe a medição de temperatura de alimentação, e ambos usam os estados medidos. A otimização penaliza erro nos dois estados e variação das duas vazões. Adotamos limites didáticos de 0 a 30 m³/min na alimentação e 0 a 80 kg/min no vapor. O modelo de referência usa um bloco MPC do Simulink com estimação interna. Os traços originais ainda precisam ser exportados para estabelecer equivalência.

A comparação padrão gera erro absoluto térmico integrado após a perturbação de 66,045 °C·min sem feedforward e 4,845 °C·min com feedforward. Esses valores pertencem à reconstrução Python, com os parâmetros e hipóteses acima. Os dois ensaios são idênticos até a perturbação e o MPC com medição reagiu na amostra do degrau.

Na raiz da Toolbox:

```text
python -m unittest mpc.teste_tanque_disciplina
python -c "from mpc.interface import simular_mpc; print(simular_mpc()['metricas'])"
```

## LQR discreto do tanque aquecido

`lqr_disciplina.py` converte o script completo `tanque_aquecido_LQR.m`. Preserva a linearização no ponto arredondado de 2,0408 m e 45,4 °C, inclusive a pequena derivada térmica em relação ao nível; o MPC utiliza outro ponto, o equilíbrio exato. O LQR preserva as três entradas manipuladas, os pesos unitários e os 50 passos de 0,1 min. A vazão de alimentação está em m³/min, a temperatura em °C, e a vazão de vapor em kg/min. As séries são registradas depois do avanço do estado em cada amostra, como no MATLAB, e o custo usa os desvios. A exportação usa minutos como eixo comum. O ensaio reproduz a simulação linear sem saturação do script.

Na raiz da Toolbox:

```text
python -m mpc.lqr_disciplina --csv lqr-tanque.csv
python -m unittest mpc.teste_lqr_disciplina
```

Os testes conferem as Jacobianas contra diferenças finitas, a condição de Riccati, os polos, a ordem dos registros e o custo acumulado. A conferência dos próprios sinais contra traços exportados pelo MATLAB depende de uma execução de referência.

## Estudo integrado e regressão incremental

O notebook `../notebooks/mpc-integrado.ipynb` está disponível para execução local e reúne predição, restrições, sintonia, tanque e economia. Execute `python validar_predicao_incremental.py` para conferir as dimensões e 30 trajetórias independentes, além de cinco cenários de sensibilidade. O coeficiente térmico legado do tanque (22.570 kJ/kg) precisa de revisão de unidade/escala antes de uso físico; não foi alterado para preservar os resultados existentes.
