# Projeto em espaço de estados

Regulação por realimentação, estimação de estados e rastreamento com ação integral. O estudo começa com um sistema normalizado de terceira ordem e culmina no modelo linearizado de um pêndulo invertido. Os ganhos são calculados por Ackermann e a simulação utiliza RK4. Soluções independentes verificam polos, dinâmica do erro e precisão da integração. Os exemplos não constituem dados experimentais.

Execute o notebook desde o início. A primeira célula de parâmetros reúne polos, condições iniciais, desajustes, interferência na medição, massas e limites de atuação. Cada seção apresenta a equação, sua implementação e uma orientação para ler os resultados.

| Parte | Pergunta de projeto | Verificação |
|---|---|---|
| Regulador | Como os polos e o limite do atuador alteram a resposta? | Ganho comparado com `place_poles`, RK4 comparado com a exponencial matricial |
| Observador | Como estimar estados usando a saída medida? | Solução analítica do erro e princípio da separação |
| Servomecanismo | Como mover o carro mantendo o pêndulo próximo da vertical? | Polos do sistema aumentado, comparação com `solve_ivp` e redução do passo |

Os painéis são executados por botão para facilitar a comparação entre cenários. O notebook também permite chamar as funções diretamente. Os gráficos usam unidades físicas no pêndulo e grandezas normalizadas no primeiro modelo. A interferência de medição adotada no observador é senoidal, com frequência de 7 Hz.

O modelo do pêndulo considera massa pontual na haste, carro sem atrito e pequenos ângulos. A alteração de massa e a saturação de força examinam o desempenho do projeto nominal. A trajetória de uma planta não linear e a equivalência numérica com uma execução MATLAB permanecem fora da validação deste estudo.

- [Notebook](toolbox.ipynb) · [Colab](https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/projeto-estados.ipynb)
- [Página e laboratório](https://the-celestino.github.io/cntrlbench/assuntos/alocacao-polos.html)
- [Feedback Systems](https://fbsbook.org/)
