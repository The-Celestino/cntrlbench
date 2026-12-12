# Controle inferencial — composição de benzeno em estágio de equilíbrio

Base de processo: [Binous et al. (2014)](https://library.wolfram.com/infocenter/mathsource/8305/binous_eid_naim.pdf). Base de controle inferencial: [Al Kalbani e Zhang (2023)](https://www.mdpi.com/1424-8220/23/2/1019). Termodinâmica: Antoine/NIST. O modelo dinâmico reduzido e os ensaios são didáticos, não reprodução da coluna ou dados reais.

[**Ver a montagem original do flash — Figura 2 (PDF, página 3)**](https://library.wolfram.com/infocenter/mathsource/8305/binous_eid_naim.pdf#page=3)

*Figura 2 — Montagem original do flash adiabático benzeno–tolueno. Fonte: Binous, Al-Mutairi e Faqir (2014), DOI 10.1002/cae.20533, p. 3 do PDF. A figura apresenta as condições do artigo, não os parâmetros do modelo dinâmico reduzido do CntrlBench. Consulta no PDF original; licença de republicação não confirmada.* [DOI](https://doi.org/10.1002/cae.20533)

![Figura 2 original do artigo complementar: coluna de destilação com controle de temperatura](https://mdpi-res.com/sensors/sensors-23-01019/article_deploy/html/images/sensors-23-01019-g002-550.jpg)

*Figura 2 de Al Kalbani e Zhang (2023), Sensors 23(2), 1019, DOI 10.3390/s23021019, CC BY 4.0. Referência complementar: coluna metanol–água com controle por temperatura dos pratos. Não é o vaso flash benzeno–tolueno simulado neste estudo.* [Artigo](https://doi.org/10.3390/s23021019) · [Licença](https://creativecommons.org/licenses/by/4.0/)

![Resposta nominal](assets/nominal.svg)

[Notebook principal](toolbox.ipynb) · [Estudo complementar anterior](estudo_complementar.ipynb) · [Página e laboratório](https://the-celestino.github.io/cntrlbench/assuntos/inferencial.html). O caderno principal compara laudo atrasado, temperatura sem pressão e estimador físico compensado, além do exemplo de estimação por filtro de Kalman. O estudo complementar conserva os demais ensaios da versão anterior.


## Leitura científica gratuita — sem login institucional

- Binous et al. (2014): [PDF integral no Wolfram Library Archive](https://library.wolfram.com/infocenter/mathsource/8305/binous_eid_naim.pdf); DOI 10.1002/cae.20533. A Wiley pode exigir assinatura.
- Al Kalbani e Zhang (2023): [artigo aberto](https://www.mdpi.com/1424-8220/23/2/1019); DOI 10.3390/s23021019. O artigo usa regressão de componentes principais, enquanto o estimador físico T+P do CntrlBench é próprio.
