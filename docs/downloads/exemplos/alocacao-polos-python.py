"""Porta o recorte de al_polos_regulador.m da ENGF96 para Python."""

import control
import numpy as np

A = np.array([[0, 1, 0], [0, 0, 1], [-1, -5, -6]])
B = np.array([[0], [0], [1]])
J = np.array([-0.1, -2, -0.5])

# Equivalentes de ctrb, rank e place do MATLAB.
rho = np.linalg.matrix_rank(control.ctrb(A, B))
K = control.place(A, B, J)

# Confira os polos obtidos para u = -Kx.
polos = np.sort(np.linalg.eigvals(A - B @ K))
np.testing.assert_allclose(polos, np.sort(J), atol=1e-10)
print(f"Posto: {rho}")
print(f"Ganho K: {K.round(6)}")
print(f"Polos: {polos.round(6)}")
