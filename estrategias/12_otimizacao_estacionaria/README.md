# Otimização de processos e estados estacionários

O caso principal calcula a mistura de menor custo que atende à produção, à capacidade das correntes e ao teor do produto. Edite as condições na primeira célula de código e observe qual restrição passa a limitar o ótimo. O gráfico mostra o intervalo viável e o custo de exigir a especificação mesmo quando a composição das correntes varia.

A solução por interseção de intervalos é conferida com HiGHS. O complemento do pêndulo mostra como obter um alvo estacionário viável pelo núcleo da igualdade, com conferência por SLSQP. Os dois casos usam parâmetros didáticos.

[Notebook](toolbox.ipynb) · [Colab](https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/otimizacao-estacionaria.ipynb) · [Site](https://the-celestino.github.io/cntrlbench/assuntos/otimizacao.html) · [Convex Optimization (texto aberto)](https://web.stanford.edu/~boyd/cvxbook/).
