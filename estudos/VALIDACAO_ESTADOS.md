# Verificação de projeto em espaço de estados — 10/12/2026

## Execução numérica

Oito células de código de projeto-estados e sete de otimizacao-estacionaria executadas em kernel Jupyter Python 3.13 local com NumPy, SciPy, pandas e Matplotlib. Fontes de cada célula comparadas com o GitHub por FNV-1a de 32 bits; para a correção do laço Horner, hash da célula ee-integrado-5: c2b0bbb6. A primeira execução revelou um erro de índice no laço de Horner; foi corrigido de coef[1] para o fatiamento dos coeficientes restantes. A reexecução concluiu sem exceções.

- Regulador: K = [-0,9; -3,75; -3,4]; polos [-2; -0,1; -0,5]. A recorrência original acumula 49,5 s no eixo 1 s.
- Observador nominal: K = [999, 295, 24]; Ke = [24, 151, -27]ᵀ. Polinômios, erro analítico e princípio de separação verificados.
- Servo: Ktil = [-280,6122449; -793,10612245; -183,93377759; -176,9668888; 255,10204082]; posição final 1,0000882898 m; força máxima 21,13788487 N. RK4 comparado com solve_ivp e passo reduzido.
- Otimização: equilíbrio do pêndulo 10 m e 0°, força aproximadamente zero; mistura nominal 55/45 kg/h e R$ 38/h; robusta 53,5714/46,4286 kg/h e R$ 38,5714/h. Validação contra SLSQP e HiGHS.
- JavaScript: ganho e IAE do regulador (74,0580061 no cenário desajustado e saturado), servo nominal, pico de comando do observador (1028,8779008 no cenário de desajuste e ruído) e mistura robusta coincidiram com Python.

**Limite de homologação:** a execução local utilizou backend gráfico Agg e não tinha ipywidgets. A rota de fallback funcionou; widgets, renderização final no navegador e sessão real Google Colab não foram testados. Saídas gráficas não foram gravadas nos notebooks remotos nesta revisão. LQR/LQI não alterados.

## Auditoria das estratégias clássicas

| Estratégia | Evidência |
|---|---|
| Cascata, feedforward, razão/limite cruzado, split-range, seletivo, Smith | ZIP fornecido com blobs idênticos à main; código analisado sintaticamente (sem comandos IPython), nenhum output salvo de erro. Não reexecutados por ausência de python-control e ipywidgets no ambiente. |
| Restrições | 41 células, 13 código, 6 com execution_count, sem output salvo de erro. Novas células ainda sem execução registrada. |
| Inferencial | 38 células, 15 código, 8 com execution_count, sem output salvo de erro. Novas células ainda sem execução registrada. |
| Adaptativo | 30 células, 12 código, 7 com execution_count, sem output salvo de erro. Novas células ainda sem execução registrada. |
| Multivariável | 50 células, 22 código, 22 com execution_count, sem output salvo de erro. Não reexecutado nesta auditoria. |

Não equivale a homologação completa das clássicas. Ainda faltam execução integral em ambiente com dependências, testes visuais, revisão final de acesso às imagens e regeneração das distribuições ZIP. As clássicas não foram modificadas neste commit.
