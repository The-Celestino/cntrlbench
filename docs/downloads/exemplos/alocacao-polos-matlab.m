% Recorte de al_polos_regulador.m, material da ENGF96.
% Linhas 6–10, 22, 24 e 32 do arquivo original.
A = [0   1  0
     0   0  1
    -1  -5 -6];
B = [0; 0; 1] ;

J = [-0.1; -2; -0.5];
rho = rank(ctrb(A,B));
K = place(A,B,J);
