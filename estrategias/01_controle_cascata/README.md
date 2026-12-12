# Controle em cascata

[Abrir no Colab](https://colab.research.google.com/drive/1NXIlPniygCnQuvOYHTX7nrvKJKcmN1B3)

## Teoria

O PI externo controla a saída principal `y` e fornece a referência de `x`. O PI interno controla `x` e atua sobre a planta. A cascata permite corrigir perturbações percebidas por `x` antes que elas cheguem a `y`.

Aplicar quando a variável intermediária responder mais rápido e medir uma perturbação relevante. Sintonizar e fechar primeiro a malha interna; projetar a externa considerando essa malha fechada.

![Diagrama de controle em cascata](assets/processo.png)

Diagrama: Bojorge, UFF, slide 11 [2].

## Modelo

Equações 20–21 de [1], p. 6:

```math
G_{p2}(s)=\frac{3e^{-3s}}{13{,}3s+1},\qquad
G_{p1}(s)=\frac{10(1-5s)e^{-5s}}{(30s+1)^3(10s+1)^2}.
```

`x` é a variável secundária (etapa rápida, `P → x`) e `y` a primária (etapa lenta, `x → y`). O zero no semiplano direito de `G_p1` produz resposta inversa. O distúrbio `D2` soma-se a `x` e `D1` soma-se a `y`. Tempo em segundos; sinais em desvios (u.a.).

Cada bloco é um `Processo`, `G(s)e^{-θs}`, e o diagrama é um `SistemaCascata` com `G_v`, `G_p2`, `G_p1`, `G_d2`, `G_d1`, `G_m2`, `G_m1` e `K_m1`. O atraso fica separado e só vira Padé de ordem 3 ao fechar as malhas. Essa planta é a "real": o projeto usa somente os modelos identificados.

## Identificação e IMC

São dois canais, cada um com ensaios de **ajuste**, **escolha** e **validação** em `dados_ensaio/`:

- secundário (`rapida`): degraus em `P` com as malhas abertas, medindo `x` (ruído de 0,015 u.a.);
- primário (`lenta`): degraus em `P`, com `x` medido como entrada e `y` medido como saída (ruído de 0,015 e 0,03 u.a.).

O notebook ajusta P1D, P2D, P3D e P2ZD por mínimos quadrados no primeiro ensaio, escolhe por parcimônia no segundo (até 1 ponto percentual do melhor FIT) e valida no terceiro. Após conferir a convergência da identificação com diferenças centrais, P1D é selecionado no canal secundário e P2D no primário, com FIT de validação de 94,7% e 97,1%, respectivamente. O painel mantém P1D como ponto de partida editável para comparar o efeito da ordem do modelo; essa escolha inicial não substitui a seleção por parcimônia.

Cada malha é reduzida a primeira ordem com atraso preservando o ganho estático e o primeiro momento; atrasos e resposta inversa ficam em `θ` (Skogestad, 2003). Para o PI:

```math
K_c=\frac{\tau}{K(\lambda+\theta)},\qquad
T_i=\tau,\qquad C(s)=K_c\left(1+\frac{1}{T_i s}\right).
```

O PID usa `K_c=(2τ+θ)/[K(2λ+θ)]`, `T_i=τ+θ/2`, `T_d=τθ/(2τ+θ)` e filtro `N=10`. Sem `λ`, usa-se `λ=max(θ, τ/2)`. A ordem do projeto é: sintonizar `G_c2` com `G_vG_p2G_m2`; fechar a malha secundária; sintonizar `G_c1` com `G_m1G_p1T_2`; e sintonizar a malha simples com `G_m1G_p1G_p2G_v`, com o mesmo tipo e o mesmo `λ` da primária. No painel, `λ` secundário de 10 s e primário de 120 s dão `K_c2=0,341` e `T_i2=13,3 s`, `K_c1=0,0387` e `T_i1=72,2 s`, e, na malha simples, `K_c=0,0135` e `T_i=75,5 s`.

O teste de velocidade compara os tempos de acomodação (faixa de 2%) da secundária e da primária, em malha fechada e nos processos em malha aberta. Se a secundária não for mais rápida, o notebook mostra o aviso de inversão; se a primária fechar menos de 3 vezes mais devagar, mostra uma nota de atenção.

## Experimento

- Comparar `x` e `y` com a perturbação `D2`, entre as etapas, e depois com `D1`, na saída principal.
- Aumentar `λ` secundário: perto de 60 s aparece a nota de atenção; em 300 s, o aviso de inversão.
- Trocar o secundário para P e o primário para PID, e reduzir `λ` primário.
- Aplicar os dois distúrbios ao mesmo tempo: `D2` senoidal e pulso em `D1`.
- Exemplo 2: reator encamisado com modelos digitados. Exemplo 3: variáveis trocadas, em que o teste acusa a inversão.
- Repetir os ensaios no [laboratório da biblioteca](https://the-celestino.github.io/cntrlbench/assuntos/cascata.html#laboratorio-cascata) ou na ferramenta **Controle em cascata** da toolbox local. Os campos são as entradas do notebook, e os dados vêm de `estudos/gerar_cascata.py`.

O erro acumulado é a integral do módulo do erro de `y` (IAE), em u.a.·s. O caso é linear e autorregulado, sem saturação nem anti-windup.

## Bibliotecas

`control`: modelos e malhas; `NumPy`: sinais e ruído; `SciPy`: identificação; `Matplotlib`: gráficos; `ipywidgets`: painéis.

## Materiais de apoio

- [Controle em Cascata — UFF](https://www.professores.uff.br/ninoska/wp-content/uploads/sites/57/2017/11/Aula-25-Controle-Cascata2017_2sem17.pdf).
- [PID I](https://www.youtube.com/watch?v=KW4IGc9pgR0) e [PID II](https://www.youtube.com/watch?v=MZpidTSxtKI) — [LASC/UFSC](https://lasc.ufsc.br/curso-de-sistemas-de-controle/).
- [MATLAB e Simulink](materiais_aula/).

## Referências

1. Franklin, T. S.; Santos, T. L. M.; Araújo, J. M. (2020). *Critério de estabilidade simplificado para sistemas lineares em cascata com atraso variável: uma abordagem via preditor de Smith Filtrado*. CBA. [Artigo](https://ojs.sba.org.br/index.php/cba/article/view/1258). Modelos: eqs. 20–21.
2. Bojorge, N. (2017). *Controle em Cascata*. UFF. [PDF](https://www.professores.uff.br/ninoska/wp-content/uploads/sites/57/2017/11/Aula-25-Controle-Cascata2017_2sem17.pdf). Diagrama: slide 11.
3. Rivera, D. E.; Morari, M.; Skogestad, S. (1986). *Internal Model Control. 4. PID Controller Design*. Ind. Eng. Chem. Process Des. Dev. [DOI](https://doi.org/10.1021/i200032a041).
4. Skogestad, S. (2003). *Simple analytic rules for model reduction and PID controller tuning*. Journal of Process Control, 13, 291–309. [DOI](https://doi.org/10.1016/S0959-1524(02)00062-8).
5. [Referências de identificação e IMC](../../README.md#referências).
