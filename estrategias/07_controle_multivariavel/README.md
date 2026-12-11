# Controle multivariável — coluna piloto de destilação binária metanol–água

Coluna piloto de destilação binária de metanol e água. Refluxo R e vapor S são as entradas manipuladas, os teores mássicos de metanol no topo e no fundo são as variáveis controladas, e a vazão de alimentação é a perturbação.

- [Notebook canônico](toolbox.ipynb) · [Colab](https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/multivariavel.ipynb) · [Página do estudo](https://the-celestino.github.io/cntrlbench/assuntos/multivariavel.html)
- Wood, R. K.; Berry, M. W. (1973). Terminal composition control of a binary distillation column. Chemical Engineering Science, 28(9), 1707–1717. DOI (referência histórica; DOI 10.1016/0009-2509(73)80025-9)
- [Material LQTA/Unicamp, modelo e canal de carga](https://lqta.iqm.unicamp.br/portugues/downloads/SPC_2.pdf#page=6)

![Figura A.1 — Diagrama original da coluna piloto de destilação e sua instrumentação](assets/fig-a1-original.webp)

*Figura A.1 — Diagrama original da coluna piloto de destilação binária e de sua instrumentação, incluindo o computador IBM 1800. Fonte: Wood e Berry (1973), Apêndice A, p. 1715. Artigo original (DOI) (referência histórica; DOI 10.1016/0009-2509(73)80025-9). Figura fornecida pelo usuário, convertida para WebP monocromático sem redesenho.*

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

Os dados não são medições brutas do artigo; são simulações próprias. O artigo original foi consultado: Apêndice A (Fig. A.1, p. 1715) e Apêndice B (eq. B-2, p. 1717). O notebook utiliza desacoplamento estático e ensaios sintéticos, não reproduz o algoritmo de desacoplamento dinâmico do artigo. O código foi reexecutado numericamente; a interface ipywidgets não foi testada.


## Leitura científica gratuita — sem login institucional

- Chuong et al. (2019): [artigo aberto, exemplo 1, equação 54](https://www.mdpi.com/2076-3417/9/12/2487); DOI 10.3390/app9122487 — mesma matriz de transferência.
- [Artigo aberto de 2023, seção 3.1](https://www.mdpi.com/2227-9717/11/12/3320); DOI 10.3390/pr11123320 — matriz e RGA.
- Lakshminarayanan et al. (1997): [PDF integral da Unicamp](https://lqta.iqm.unicamp.br/portugues/downloads/SPC_2.pdf#page=6) — canal de perturbação.
- Wood e Berry (1973): DOI 10.1016/0009-2509(73)80025-9, referência histórica opcional (acesso integral gratuito não confirmado). A figura fornecida pelo usuário permanece creditada ao artigo original.
