# Controle adaptativo — tanque cônico

[Artigo-base](https://www.mdpi.com/2227-9717/9/5/735): Urrea e Páez (2021). Planta simulada publicada; não são dados experimentais. Cone ideal, balanço de volume, linearização local, identificação P1D com validação separada, IMC-PI fixo e escalonado, saturação e anti-windup, mismatch e ruído. O caso anterior permanece como apêndice.

![Figura 1 original de Urrea e Páez: tanque cônico, altura H, nível h, raio, alimentação Q e saídas Qo e L.](https://mdpi-res.com/processes/processes-09-00735/article_deploy/html/images/processes-09-00735-g001-550.jpg)

*Figura 1 — Diagrama físico original do tanque com saída auxiliar L(t). Fonte: Urrea e Páez (2021), Processes 9(5), 735. DOI 10.3390/pr9050735. Licença CC BY 4.0; imagem sem redesenho.* [DOI](https://doi.org/10.3390/pr9050735) · [Licença CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

![Resposta nominal](assets/nominal.svg)

[Notebook principal](toolbox.ipynb) · [Estudo complementar anterior](estudo_complementar.ipynb) · [Laboratório web](https://the-celestino.github.io/cntrlbench/assuntos/adaptativo.html#laboratorio-adaptativo-piloto) · [Toolbox local](../../toolbox-controle)

Executar todas as células com NumPy, Pandas, SciPy, Matplotlib e opcionalmente ipywidgets. CSVs sintéticos são gerados em dados_adaptativo/. Não há identificação online; o escalonamento não garante superioridade global de IAE.


## Leitura científica gratuita — sem login institucional

- Urrea e Páez (2021): [artigo integral aberto CC BY](https://www.mdpi.com/2227-9717/9/5/735); DOI 10.3390/pr9050735.
- Sankaran (2014): [PDF integral na revista CEAI](https://www.ceai.srait.ro/index.php/ceai/article/download/2124/1316); DOI 10.61416/ceai.v16i4.2124.
