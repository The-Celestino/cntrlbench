# Controle por restrições — bancada piloto de nível

Estudo fundamentado em [Gnoatto et al. (2016)](https://periodicos.uff.br/engevista/article/download/9067/6540/38349) e [Åström e Rundqwist (1989)](https://cse.lab.imtlucca.it/~bemporad/teaching/controllodigitale/pdf/Astrom-ACC89.pdf). Os ensaios e o controlador são extensão didática, não resultados experimentais.

![Esquema](assets/bancada.svg)

![Resposta nominal](assets/nominal.svg)

- [Notebook](toolbox.ipynb): identificação, PI-IMC, MIN, tracking, validação e robustez.
- [Página e laboratório](https://the-celestino.github.io/cntrlbench/assuntos/override.html).
- Toolbox local: Controle por restrições.

Execute com numpy, pandas, scipy, matplotlib e opcionalmente ipywidgets. O misturador original foi preservado. Não constitui garantia de segurança industrial.


## Leitura científica gratuita — sem login institucional

- Gnoatto et al. (2016): [PDF integral UFF](https://periodicos.uff.br/engevista/article/download/9067/6540/38349); DOI 10.22409/engevista.v18i2.728.
- Morohoshi e Deng (2025): [artigo aberto, seção 2.2](https://www.mdpi.com/2227-9717/13/5/1266); DOI 10.3390/pr13051266. Fundamenta o PI com back-calculation clássico, não sua extensão não linear.
- Åström e Rundqwist (1989): [PDF integral em material acadêmico IMT Lucca](https://cse.lab.imtlucca.it/~bemporad/teaching/controllodigitale/pdf/Astrom-ACC89.pdf); DOI 10.23919/ACC.1989.4790464. A IEEE pode exigir assinatura; não é necessário acessá-la.
