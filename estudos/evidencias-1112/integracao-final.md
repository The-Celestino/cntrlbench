# Integração dos cinco estudos com o PR #6

Bases: PR #6 em 3b2ccb6 e revisão local dos cinco estudos em 77e26cc, mais a
correção local de paridade com site e Toolbox. As duas linhas de trabalho
foram integradas em cópia separada: nenhuma alteração no worktree original.
A nota térmica legada do MPC foi preservada; LQR e LQI não foram alterados.

- Cinco notebooks executados em kernel limpo: Multivariável, Inferencial,
  Adaptativo, Projeto em espaço de estados e Otimização estacionária.
- Três cópias de cada principal (estratégia, download e Toolbox) e os dois
  ZIPs comparados byte a byte; ambos os ZIPs passaram no teste de integridade
  e o instalável não tem entradas duplicadas.
- Toolbox: 23 testes de controle passaram. Publicação: 5 testes passaram,
  incluindo paridade de seis imagens com as células dos cadernos exatos.
- O Multivariável conserva um único estudo complementar do tanque.
  Inferencial e Adaptativo preservam e vinculam seus ensaios anteriores
  pelos cadernos complementares. As páginas diferenciam escala de bancada e
  modelo em metros. Otimização usa a figura de incerteza do caderno novo.
- O caso de estados já mostra os picos do ensaio atual, 7,620 e 8,011 graus,
  em vez de resultados de uma versão anterior.

Não confundir execução Jupyter local com Colab autenticado. O teste anterior
de Cascata no Colab está em homologacao-figuras-windows.md; Seletivo e Smith
não tiveram seus widgets confirmados na nuvem, e esta rodada não homologa
widgets Colab dos cinco novos estudos nem instalação sem Python.

## Iniciador do ZIP integrado no Windows

Em uma extração nova, o iniciador clássico do pacote abriu o servidor local.
Os cinco downloads responderam HTTP 200 e têm os mesmos bytes do checkout.
O HTML inicial e os oito módulos JavaScript verificados responderam HTTP 200,
incluindo os de Cascata, Seletivo e Smith. O teste foi feito com Python
disponível; não substitui a homologação interativa registrada na rodada anterior.
