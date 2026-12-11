# Controle por antecipação (feedforward)

[Abrir no Colab](https://colab.research.google.com/drive/132PqVwWt00uGhxk0T4wMzUwh8kETtNNf)

## Teoria

Medir a perturbação e calcular uma ação de compensação antes de surgir erro na saída. O PI corrige o erro restante. Aplicar quando a perturbação puder ser medida a tempo e seu efeito no processo for conhecido.

![Diagrama de antecipação com PI](assets/diagrama_teorico.jpg)

Diagrama gerado por IA. A perturbação também atua no processo pelo canal `Gd`.

```math
F(s)=-\frac{G_d(s)}{G_u(s)},\qquad u=u_{PI}+F(s)d_{medido}.
```

O sinal negativo compensa o efeito da perturbação. Atraso de medição e erro de modelo reduzem a eficácia da antecipação.

## Modelo

![Compressor e válvula de reciclo](assets/processo.png)

Modelo de [1], eqs. 18–19; imagem: Fig. 2, p. 2.

```math
G_d(s)=\frac{0{,}3092s+0{,}08813}{s^2+0{,}672s+0{,}1764},\qquad
G_u(s)=\frac{0{,}3211s+0{,}1927}{s^2+0{,}6s+0{,}16}.
```

`Gu`: ação da válvula; `Gd`: efeito da alimentação. Sinais em desvios normalizados; tempo em unidades do modelo (u.t.). A conversão desses canais para unidades físicas não está especificada. A simulação representa o modelo linear local do compressor.

## Identificação e IMC

São dois canais, cada um com ensaios de **ajuste**, **escolha** e **validação** em `dados_ensaio/` (degraus de ±0,2 e ruído de desvio-padrão 0,004):

- `acao` (válvula → vazão): degraus na válvula com o PI em manual;
- `perturbacao` (alimentação → vazão): válvula fixa e degraus na alimentação.

O notebook ajusta P1D, P2D e P3D por mínimos quadrados no primeiro ensaio, com ganho positivo ou negativo, escolhe por parcimônia no segundo (até 1 ponto percentual do melhor FIT) e valida no terceiro. No caso publicado, P2D vence no canal da válvula (FIT de validação de 92,8%) e P1D no da alimentação (84,7%). A planta tem zero e polos complexos; P1D/P2D/P3D de polos reais são aproximações.

Cada canal é reduzido a primeira ordem com atraso preservando o ganho estático e o primeiro momento, `τ_eq = d₁/d₀ − n₁/n₀`. Para o PI:

```math
K_c=\frac{\tau_{eq}}{K(\lambda+\theta)},\qquad T_i=\tau_{eq},\qquad
C(s)=K_c\left(1+\frac{1}{T_i s}\right).
```

Com o modelo identificado e λ = 4 u.t., `K_c = 0,503` e `T_i = 2,443 u.t.`

## Compensador de antecipação

`F = −Gd/Gu` é calculado com os modelos identificados, em três versões: **estática** (`−K_d/K_u`), **avanço-atraso** (com os modelos reduzidos) e **dinâmica** (razão completa). Quando `θd < θu`, o avanço não é realizável e o atraso de `F` vai a zero; quando `F` é impróprio, recebe o filtro `1/(τ_f s+1)^n`; se `Gu` tiver zero no semiplano direito, recua para avanço-atraso. O compensador **ideal**, com os dois canais publicados, serve de referência. No caso publicado, o dinâmico identificado tem `F(0) = −0,4216`, `F(∞) = −2,732`, atraso de 0,27 u.t. e filtro `1/(0,244s+1)`.

A malha é simulada bloco a bloco com `control.interconnect`, pelos nomes dos sinais do diagrama (`r, e, u_fb, u_ff, u, m, y, y_m, d, d_m`), com atrasos exatos `z^{-n}`. Estão disponíveis atraso e ruído na medida da carga, erro de ganho em `Gd`, perturbação não medida, saturação do comando com anti-windup por retrocálculo e dinâmica de atuador e sensor. `executar_antecipacao(...)` encadeia identificação, IMC, projeto de `F`, simulação e comparação em uma chamada.

## Experimento

- Comparar só PI, só antecipação e PI + antecipação com queda de alimentação de 0,2 entre 10 e 35 u.t. No ponto de partida, o IAE cai de 0,800 (só PI) para 0,147 (PI + antecipação).
- Aumentar o atraso da medida e observar quando a compensação deixa de evitar o primeiro pico.
- Alterar o efeito real da alimentação; 1,3 corresponde a um ganho 30% maior. A curva só antecipação fica com erro permanente; o PI o remove.
- Trocar o compensador e comparar o maior desvio e a variação do comando: o avanço também amplifica o ruído da medida.
- Variar λ: muda o PI, não a antecipação.
- Exemplo 2: modelos digitados com avanço não realizável. Exemplo 3: somente os dados.
- Repetir os ensaios no [laboratório da biblioteca](https://the-celestino.github.io/cntrlbench/assuntos/feedforward.html#laboratorio-antecipacao) ou na ferramenta **Controle feedforward** da toolbox local. Os campos são as entradas do painel do notebook, e os dados vêm de `estudos/gerar_antecipacao.py`.

O erro acumulado é a integral do módulo do erro da vazão (IAE).

## Bibliotecas

`control`: funções de transferência, discretização e `interconnect`; `NumPy`: sinais e ruído; `SciPy`: identificação; `Matplotlib`: gráficos; `ipywidgets`: painéis.

## Materiais de apoio

- [Controle antecipatório — UFF](https://www.professores.uff.br/ninoska/wp-content/uploads/sites/57/2017/08/Aula_24_Controle_FForward_1sem2015.pdf).
- [Controle de processos — IFC](https://professor.luzerna.ifc.edu.br/ricardo-kerschbaumer/wp-content/uploads/sites/43/2020/12/Aula-8-Controle-de-processos.pdf).
- [PID I](https://www.youtube.com/watch?v=KW4IGc9pgR0) e [PID II](https://www.youtube.com/watch?v=MZpidTSxtKI) — [LASC/UFSC](https://lasc.ufsc.br/curso-de-sistemas-de-controle/).
- [MATLAB e Simulink](materiais_aula/).

## Referências

1. Yang, B. B. P.; Mendes, P. R.; Normey-Rico, J. E.; Branco, A. F.; Vettorazzo, C. (2018). *Controle regulatório PI+FeedForward antisurge aplicado a compressores para plataformas de produção de petróleo e gás*. CBA. [Artigo](https://ojs.sba.org.br/index.php/cba/article/view/812). Modelos: eqs. 18–19; imagem: Fig. 2.
2. [Referências de identificação e IMC](../../README.md#referências).
