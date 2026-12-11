# Controle adaptativo — tanque cônico

[Artigo-base](https://doi.org/10.3390/pr9050735): Urrea e Páez (2021). Planta simulada publicada; não são dados experimentais. Cone ideal, balanço de volume, linearização local, identificação P1D com validação separada, IMC-PI fixo e escalonado, saturação e anti-windup, mismatch e ruído. O caso anterior permanece como apêndice.

![Esquema próprio](assets/tanque.svg)

![Resposta nominal](assets/nominal.svg)

[Notebook](toolbox.ipynb) · [Laboratório web](https://the-celestino.github.io/cntrlbench/assuntos/adaptativo.html#laboratorio-adaptativo-piloto) · [Toolbox local](../../toolbox-controle)

Executar todas as células com NumPy, Pandas, SciPy, Matplotlib e opcionalmente ipywidgets. CSVs sintéticos são gerados em dados_adaptativo/. Não há identificação online; o escalonamento não garante superioridade global de IAE.
