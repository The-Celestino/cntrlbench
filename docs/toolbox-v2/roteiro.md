# Toolbox de Controle Avançado v2

## Objetivo

Converter projetos MATLAB em projetos Python editáveis, com diagnóstico por arquivo e verificação numérica quando houver referência. A landing page dá acesso ao Conversor, ao Comparador de controladores, ao Maker de diagramas e aos exemplos da disciplina.

## Base da etapa zero

Este branch parte da versão anterior em `main` (`7fa24d8`), que contém os notebooks e materiais de controle clássico. Este primeiro commit registra o plano de trabalho. Os projetos reais para validação e suas saídas de referência serão selecionados com o responsável antes da implementação.

## Etapas e critérios

| Etapa | Entrega | Validação conjunta |
| --- | --- | --- |
| 0 | Roteiro, decisões e branch | Confirmar escopo, projeto piloto e referência |
| 1 | Inventário de arquivo, pasta ou ZIP | Classificar MATLAB, Simulink e auxiliares, apontar entrada e dependências, explicar itens ambíguos ou incompatíveis |
| 2 | Conversão e equivalência | Executar o projeto piloto em Python e comparar sinais contra a referência com tolerâncias declaradas |
| 3 | Análise e Comparador | Repetir o cenário em controladores distintos e identificar violações em uma varredura de parâmetros |
| 4 | Aplicação local, landing page e Maker | Instalar em máquina limpa, abrir a interface local, editar e exportar um diagrama e percorrer um exemplo da disciplina |
| 5 | Extensões | Avaliar IA assistiva, geração de Simulink, modelo por descrição e hospedagem online |

Cada etapa recebe um agente dedicado, commits pequenos e evidências de validação. A próxima etapa começa após revisão conjunta.

## Diretrizes técnicas propostas

- Aceitar entradas variadas e informar o nível de suporte por arquivo. Classificação, conversão e equivalência são verificações distintas.
- Inspecionar ZIPs com limites de extração e validar caminhos. Durante o inventário, ler os arquivos sem executar scripts ou callbacks.
- Reportar o arquivo, o símbolo ou a linha, o motivo e uma ação possível. Distinguir conversão parcial, bloqueio, conversão sem referência e equivalência verificada.
- Gerar Python legível e executável de forma independente. Usar análise sintática e regras testáveis. Avaliar assistência de IA com os mesmos critérios de equivalência.
- Exportar código, dependências, instruções, dados e configuração das análises. Usar a mesma representação de planta e cenário no Conversor e no Comparador.
- Distribuir primeiro como aplicação Python local com interface no navegador. O GitHub hospeda o código, as versões para download e a landing page.
- Tratar modelos gerados a partir de descrições como candidatos a simulação. A evolução para gêmeo digital exige medições, calibração e validação.
