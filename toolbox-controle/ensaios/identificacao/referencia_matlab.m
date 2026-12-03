function referencia_matlab()
%REFERENCIA_MATLAB  Gera a referencia MATLAB do material identificacao_sistemas.
%
%   Rode no MATLAB, com esta pasta (ensaios/identificacao) como pasta atual:
%
%       >> referencia_matlab
%
%   O script usa os arquivos originais de material/ (estimacao.m, sim_simb.m,
%   tanque.m e sim_tanque_teste.mdl), simula o diagrama, repete a identificacao
%   do estimacao.m e grava referencia_identificacao.mat nesta pasta.
%   Depois, na pasta toolbox-controle, rode:
%
%       python -m unittest ensaios.teste_referencia_matlab
%
%   Requer Simulink, Control System Toolbox e System Identification Toolbox.
%   O modelo nao e salvo: qualquer ajuste temporario e descartado no fim.

pasta = fileparts(mfilename('fullpath'));
material = fullfile(pasta, 'material');
addpath(material);
limpeza = onCleanup(@() rmpath(material));
modelo = 'sim_tanque_teste';

ref = struct();
ref.versao_matlab = version;
ref.data = datestr(now, 31);

% 1) InitFcn do modelo (sim_simb). Registra se ele roda ate o fim no MATLAB:
%    a linha [num,den]=tfdata(sys,'v') usa um sistema com 2 saidas e 3 entradas.
try
    evalin('base', 'sim_simb');
    ref.initfcn_ok = 1;
    ref.initfcn_erro = '';
catch erro
    ref.initfcn_ok = 0;
    ref.initfcn_erro = erro.message;
end
fprintf('InitFcn sim_simb: %s\n', ternario(ref.initfcn_ok, 'rodou ate o fim', ref.initfcn_erro));

% 2) Simulacao do diagrama. Se o InitFcn falhar, usa os mesmos valores do
%    sim_simb.m (linhas 25 a 46) e desliga o InitFcn so nesta execucao.
load_system(modelo);
fechar = onCleanup(@() close_system(modelo, 0));
if ~ref.initfcn_ok
    evalin('base', 'Fi_nom=10; Ti_nom=40; Fv_nom=10; L_nom=2.0408; T_nom=45.4; Ts=0.1;');
    set_param(modelo, 'InitFcn', '');
end
saida = sim(modelo, 'ReturnWorkspaceOutputs', 'on');
ref.L_med = saida.get('L_med');
ref.Fi_med = saida.get('Fi_med');
ref.T_med = saida.get('T_med');
ref.tout = saida.get('tout');
fprintf('Diagrama simulado: %d amostras de L_med.\n', numel(ref.L_med));

% 3) Identificacao, igual ao estimacao.m, para varias estruturas.
L_med = ref.L_med;
Fi_med = ref.Fi_med;
Ts = 0.1;
n = length(L_med);
ne = fix(0.8*n);
ze = iddata(L_med(1:ne), Fi_med(1:ne), Ts);
zv = iddata(L_med(ne+1:end), Fi_med(ne+1:end), Ts);
ref.n = n;
ref.ne = ne;

estruturas = {'P1', 'P1D', 'P2', 'P1Z', 'P2U'};
nomes = {'Kp', 'Tp1', 'Tp2', 'Tp3', 'Tw', 'Zeta', 'Td', 'Tz'};
ref.modelos = struct();
for i = 1:numel(estruturas)
    tipo = estruturas{i};
    m = pem(ze, idproc(tipo));
    registro = struct();
    for j = 1:numel(nomes)
        try
            valor = m.(nomes{j});
            if isstruct(valor)
                valor = valor.value;
            end
            registro.(nomes{j}) = double(valor);
        catch
            registro.(nomes{j}) = NaN;
        end
    end
    [~, ajuste] = compare(zv, m);
    registro.ajuste_validacao = double(ajuste);
    try
        registro.ajuste_estimacao = m.Report.Fit.FitPercent;
    catch
        registro.ajuste_estimacao = NaN;
    end
    ref.modelos.(tipo) = registro;
    fprintf('%-4s Kp=%.5g  fit validacao=%.2f %%\n', tipo, registro.Kp, registro.ajuste_validacao);
end

% Simulacao livre do P1, como a linha 24 do estimacao.m.
m1 = pem(ze, idproc('P1'));
try
    ref.yest_P1 = idsim(Fi_med(1:ne), m1);
catch
    ref.yest_P1 = sim(m1, Fi_med(1:ne));
end

arquivo = fullfile(pasta, 'referencia_identificacao.mat');
save(arquivo, '-struct', 'ref', '-v7');
fprintf('\nReferencia gravada em %s\n', arquivo);
end

function texto = ternario(condicao, sim, nao)
if condicao
    texto = sim;
else
    texto = nao;
end
end
