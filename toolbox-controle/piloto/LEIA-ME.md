# Piloto de conversão MATLAB → Python

Conversão manual dos arquivos `circuito_RLC_servo.m` e `RLC.m` da pasta de LQI da disciplina. O caso mantém L = 20 H, C = 0,5 F, R = 2 Ω, pesos unitários, referência de 10 V, estados iniciais nulos e intervalo de 0 a 25 s. As variáveis representam corrente, tensão no capacitor e integral do erro.

Em uma instalação com Python 3.11 ou superior, execute a partir desta pasta:

```text
python -m pip install numpy scipy plotly
python circuito_rlc_lqi.py
```

Abra `relatorio_rlc.html` no navegador. O HTML contém a biblioteca do gráfico e funciona offline. A varredura compara R de 1, 2 e 3 Ω com o mesmo ganho LQI calculado para 2 Ω.

A resposta nominal é conferida por dois caminhos numéricos no SciPy, RK45 e resposta ao degrau em espaço de estados. Uma comparação com sinais exportados do MATLAB ainda precisa ser feita para verificar a equivalência com a ferramenta de origem.

## Resultado da execução local

A diferença máxima entre as duas simulações foi de 5,16 × 10⁻⁹ V, considerando a tensão do capacitor e a tensão aplicada. A maior parte real dos polos da malha nominal foi −0,2182 s⁻¹. Esses valores verificam a execução do piloto e a estabilidade da malha linear nominal.

O gráfico interativo ajuda a responder se o mesmo controlador continua respondendo de forma aceitável quando a resistência varia. As três curvas usam a mesma referência e o mesmo ganho. A faixa de 1 a 3 Ω é ilustrativa e pode ser alterada no código.
