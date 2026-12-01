# Piloto de alocação de polos

Foram portados os três arquivos MATLAB de `alocacao_polos (1).zip`. As funções preservam os parâmetros e a ordem das operações de cada exercício. Os relatórios interativos são arquivos HTML que abrem no navegador e funcionam offline.

| MATLAB | Python | Verificação |
| --- | --- | --- |
| `al_polos_regulador.m` | `regulador()` | Polos de malha fechada e recorrência por exponencial matricial no tempo acumulado |
| `al_polos_estimador.m` | `estimador()` | Polinômios característicos da malha e do estimador, além da recorrência no tempo acumulado |
| `al_polo_servo.m` | `servo()` | Polinômio do sistema aumentado e concordância entre resposta em espaço de estados e RK45 |

Com NumPy, SciPy e Plotly instalados, execute nesta pasta:

```text
python alocacao_polos.py regulador
python alocacao_polos.py estimador
python alocacao_polos.py servo
```

## Pontos para interpretar os resultados

- No regulador e no estimador, o MATLAB atualiza o estado anterior com uma transição calculada para `t(i)` inteiro. As transições se acumulam e a última propagação corresponde a 50,5 s, embora o eixo original vá até 1 s. O regulador em Python preserva a recorrência e põe no mesmo gráfico a resposta que usa diretamente o tempo físico do eixo.
- No estimador, o erro inicial é zero e a medida da planta perturbada é calculada, mas não realimenta a estimativa no algoritmo original. A trajetória desse exemplo ilustra a propagação programada. Para ensaiar convergência a partir de erro inicial e realimentação pela saída, use a ferramenta **Observador de estados** da Toolbox.
- No servo, o Python usa 1.001 pontos uniformes entre 0 e 10 s. O MATLAB escolhe a malha de amostragem na chamada `step(sys,10)`, então a comparação precisa usar instantes comuns.
- Os três ensaios passaram nas verificações numéricas locais. A comparação direta com saídas exportadas do MATLAB fica pendente.
