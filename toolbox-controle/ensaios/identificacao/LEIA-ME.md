# Identificação de sistemas: conversão e validação

Esta pasta guarda o material `identificacao_sistemas` da disciplina (em `material/`)
e o que é preciso para conferir a conversão Python contra o MATLAB.

## Como a conversão funciona

Ao converter o ZIP ou RAR do material pela Toolbox, saem quatro módulos Python:

| Fonte MATLAB | Python gerado | Papel |
| --- | --- | --- |
| `tanque.m` | `fonte_..._tanque.py` | S-function do tanque (EDOs de nível e temperatura) |
| `sim_simb.m` | `fonte_..._sim_simb.py` | linearização e valores nominais (InitFcn do modelo) |
| `sim_tanque_teste.mdl` | `ensaio_sim_tanque_teste.py` | o diagrama Simulink simulado em Python |
| `estimacao.m` | `fonte_..._estimacao.py` | a identificação do modelo de processo |

- O ensaio roda o `sim_simb` como o InitFcn, simula o diagrama (entrada `Fi` chaveada,
  ruído de medição, S-function do tanque) e entrega `L_med`, `Fi_med` e `T_med`.
- A estimação importa esses dados do ensaio. A cadeia `iddata → idproc → pem → idsim`
  vira uma chamada única, `_ident.identificar(...)`. O `compare` desenha o gráfico com
  o ajuste em %.
- Tudo roda só com Python: `python fonte_..._estimacao.py`.

Diferença conhecida: os ruídos e a sequência de chaveamento usam o gerador do NumPy.
A semente é respeitada, mas os números sorteados não são os do MATLAB. Por isso a
validação compara parâmetros e ajustes, e não amostra por amostra.

Sobre o `sim_simb.m`: a linha `[num,den]=tfdata(sys,'v')` usa um sistema com 2 saídas
e 3 entradas, e a opção `'v'` é para sistemas SISO. Em Python essa linha falha. Como
InitFcn, o script roda em modo tolerante: as linhas que falham são puladas com aviso e
as variáveis que o diagrama usa (`Fi_nom`, `L_nom`, `T_nom`, `Ts`) continuam definidas.
O script de referência registra se o MATLAB também falha nessa linha.

## Validação com o MATLAB (passo C)

1. No MATLAB, abra esta pasta (`ensaios/identificacao`) e rode:

   ```matlab
   referencia_matlab
   ```

   Requer Simulink, Control System Toolbox e System Identification Toolbox. O script
   simula o diagrama original, repete a identificação do `estimacao.m` para P1, P1D, P2,
   P1Z e P2U e grava `referencia_identificacao.mat` aqui. O modelo não é salvo.

2. Na pasta `toolbox-controle`, rode:

   ```
   .venv\Scripts\python.exe -m unittest ensaios.teste_referencia_matlab -v
   ```

O teste confere três coisas:

- **Identificação (B1/B3):** com os mesmos dados do MATLAB, o `pem` em Python chega aos
  mesmos Kp e Tp1 do P1 (2 % e 3 %). Nas outras estruturas, a resposta dinâmica dos dois
  modelos coincide e o ajuste fica a até 1 ponto percentual.
- **Tanque (A3):** com a mesma entrada `Fi` do MATLAB, o tanque convertido segue o nível
  do Simulink. Sobra só o ruído de medição.
- **Diagrama inteiro (A3):** o ensaio Python, com o seu próprio sorteio, leva a um P1
  compatível com o do MATLAB (Kp a 5 %, Tp1 a 8 %, ajuste a até 4 pontos).

Sem o arquivo de referência, esses testes são pulados. Os testes que não dependem do
MATLAB ficam em `ensaios/teste_identificacao.py` e `ensaios/teste_simulink.py`.
