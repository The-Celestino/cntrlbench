# Controle multivariável — coluna Wood–Berry

Coluna piloto de destilação binária de metanol e água. Refluxo R e vapor S são as entradas manipuladas, os teores mássicos de metanol no topo e no fundo são as variáveis controladas, e a vazão de alimentação é a perturbação.

- [Notebook canônico](toolbox.ipynb) · [Colab](https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/multivariavel.ipynb) · [Página do estudo](https://the-celestino.github.io/cntrlbench/assuntos/multivariavel.html)
- [Wood, R. K.; Berry, M. W. (1973). Terminal composition control of a binary distillation column. Chemical Engineering Science, 28(9), 1707–1717. DOI](https://doi.org/10.1016/0009-2509(73)80025-9)
- [Material LQTA/Unicamp, modelo e canal de carga](https://lqta.iqm.unicamp.br/portugues/downloads/SPC_2.pdf#page=6)

![Esquema didático da coluna](assets/coluna.svg)

*Esquema simplificado elaborado pelo CntrlBench, baseado no processo de Wood e Berry (1973). As malhas auxiliares de nível e pressão foram omitidas. O vapor de serviço e o condensado não se misturam às correntes de processo.*

## Metodologia

Ensaios sintéticos gerados no notebook a partir da planta publicada. Separam-se ajuste, escolha e validação; modelos P1D/P2D são comparados por parcimônia. A RGA identificada é [[2,011, −1,011], [−1,011, 2,011]]. São projetados PI descentralizado e PI com desacoplador estático, usando sintonia IMC. Avaliam-se referências individuais, carga, mismatch, ruído e saturação.

| Canal | FIT de validação |
|---|---:|
| G11 | 97,83% |
| G12 | 98,42% |
| G21 | 96,00% |
| G22 | 98,53% |

![Validação dos modelos](assets/validacao.png)

No degrau de topo, o IAE do fundo cai de 36,751 para 1,452 p.p.·min (96,05%). Com saturação de ±0,12 lb/min, o desacoplamento pode piorar o desempenho. O tanque aquecido original permanece como exemplo complementar.

![Comparação nominal](assets/resposta-topo.png)
![Degrau de fundo](assets/resposta-fundo.png)
![Carga de alimentação](assets/resposta-carga.png)
![Saturação dos atuadores](assets/robustez.png)

Os dados não são medições brutas do artigo; são simulações próprias. O texto integral do artigo não foi utilizado. O código foi reexecutado numericamente; a interface ipywidgets não foi testada.
