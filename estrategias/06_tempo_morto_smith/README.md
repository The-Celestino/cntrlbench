# Tempo morto e preditor de Smith

[Abrir no Colab](https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/estrategias/06_tempo_morto_smith/toolbox.ipynb)

## Teoria

O preditor de Smith usa um modelo do processo para fornecer ao PI a saída prevista sem atraso, `ŷ₀`. A diferença entre a medição `y` e o modelo atrasado `ŷθ` volta à malha e corrige erros de modelo e cargas. Sem essa realimentação, o preditor seria só uma simulação em malha aberta.

Com modelo exato, o atraso sai da equação característica, mas não da resposta:

```math
y_{fb}=\hat y_0+F(s)\,(y-\hat y_\theta),\qquad
\frac{Y(s)}{R(s)}=\frac{C(s)G_0(s)}{1+C(s)G_0(s)}\,e^{-\theta s}.
```

Aplicar quando o atraso for grande em relação à constante de tempo e houver um modelo confiável do processo. O ganho diminui quando o atraso real se afasta do atraso do modelo, e a rejeição de carga continua limitada pela dinâmica de malha aberta.

![Diagrama do preditor de Smith com PI](assets/malha-smith.png)

Diagrama: CntrlBench, a partir da Figura 7 de [1] e do exemplo da MathWorks [6].

## Modelo

Malha de temperatura do tanque da planta didática SMAR PD3, Equações 1 a 4 e Tabela 1 de [1]:

```math
G(s)=\frac{R}{RCs+1}\,e^{-\theta s},\qquad C=89\,000\ \mathrm{J}/{}^\circ\mathrm{C},\qquad \theta=25\ \mathrm{s}.
```

| Vazão (l/h) | R = K (°C/W) | τ = RC (s) |
| --- | --- | --- |
| 200 | 0,00485 | 431,65 |
| 400 | 0,0022 | 196 |
| 600 | 0,00165 | 146,85 |

Entrada: potência no aquecedor (W). Saída: temperatura da água (°C). Sinais em desvios do ponto de operação. O tempo morto de 25 s é a média das medições de subida e descida das Tabelas 2 a 8, que vão de 19 a 45 s. A potência máxima de cerca de 6 kW é uma estimativa feita no caderno com ΔT/K nas Figuras 11, 13 e 15; a monografia não informa esse valor.

## Identificação e IMC

Identificar o canal `temperatura` conforme o [procedimento de identificação](../../README.md#identificação). O ensaio de ajuste repete o formato das Figuras 9 a 15: degrau de 0 a 6 kW aos 25 s e retorno aos 800 s, amostragem de 1 s e ruído de 0,15 °C. O atraso inicial do ajuste usa o mesmo critério das Tabelas 2 a 8.

PI-IMC com e sem preditor:

```math
K_c^{\text{sem}}=\frac{\tau}{K(\lambda+\theta)},\qquad
K_c^{\text{com}}=\frac{\tau}{K\lambda},\qquad T_i=\tau.
```

Com o preditor, o PI é projetado para `G₀(s)` sem o atraso. A opção `simc` usa `Ti = min(τ, 4(λ+θ_visto))`, que melhora a rejeição de carga [5]. O caderno também reproduz o PID A (`P = 387,02`, `I = 11,45`) e o PID B (`P = 9900`, `I = 292`) da monografia, com `Kc = P` e `Ti = P/I`.

## Experimento

- Reproduzir as Figuras 25 a 33 e a Tabela 9 de [1], com rampa de 1/30 °C/s na referência.
- Comparar PI-IMC com e sem preditor e varrer λ.
- Limitar o aquecedor a 0–6 kW, com anti-windup, e medir o efeito do ruído na potência.
- Manter o modelo identificado a 400 l/h e variar a vazão real (200 a 600 l/h) e o atraso real (19 a 45 s).
- Aplicar uma queda de 1 kW na potência útil e comparar `Ti = τ` com a regra SIMC.
- Chamar `estudo_preditor_smith(...)` com todos os parâmetros: planta, modelo ou ensaios, sintonia, filtro, sinais, cargas, ruído e limites.
- Repetir os ensaios no [laboratório da biblioteca](https://the-celestino.github.io/cntrlbench/assuntos/tempo-morto.html#laboratorio-tempo-morto) ou na ferramenta **Preditor de Smith** da toolbox local. Os campos são os argumentos de `estudo_preditor_smith`, e os dados vêm de `estudos/gerar_tempo_morto.py`.

O IAE está em °C·s. A planta é linear; o atraso é simulado sem aproximação, como `z^-d` em tempo discreto, com passo de 0,5 s.

## Bibliotecas

`control`: blocos, `interconnect`, `summing_junction`, `nlsys` e margens; `NumPy`: sinais e ruído; `SciPy`: identificação; `Matplotlib`: gráficos; `ipywidgets`: painéis.

## Materiais de apoio

- [Monografia de Santa Clara (2015)](materiais_aula/).
- [Exemplo da MathWorks com `connect` e `sumblk`](https://www.mathworks.com/help/control/ug/control-of-processes-with-long-dead-time-the-smith-predictor.html).
- [Estudo da biblioteca](https://the-celestino.github.io/cntrlbench/assuntos/tempo-morto.html).

## Referências

1. Santa Clara, R. S. (2015). *Análise de um compensador de tempo morto na malha de temperatura da PD3 da SMAR*. Monografia, Engenharia Elétrica, UFV. [PDF](https://www3.dti.ufv.br/sig_del/consultar/download/293). Modelo: Eqs. 1–4 e Tabela 1; tempo morto: Tabelas 2–8; PIDs: Eqs. 5–6; resultados: Figuras 25–33 e Tabela 9.
2. Smith, O. J. M. (1957). Closer control of loops with dead time. *Chemical Engineering Progress*, 53(5), 217–219.
3. Normey-Rico, J. E.; Camacho, E. F. (2008). Dead-time compensators: A survey. *Control Engineering Practice*, 16(4), 407–428. [DOI](https://doi.org/10.1016/j.conengprac.2007.05.006).
4. Rivera, D. E.; Morari, M.; Skogestad, S. (1986). Internal Model Control. 4. PID Controller Design. [DOI](https://doi.org/10.1021/i200032a041).
5. Skogestad, S. (2003). Simple analytic rules for model reduction and PID controller tuning. *Journal of Process Control*, 13(4), 291–309. [DOI](https://doi.org/10.1016/S0959-1524(02)00062-8).
6. MathWorks. *Control of Processes with Long Dead Time: The Smith Predictor*. [Página](https://www.mathworks.com/help/control/ug/control-of-processes-with-long-dead-time-the-smith-predictor.html).
7. [Referências de identificação e IMC](../../README.md#referências).
