import unittest

import numpy as np

from mpc.lqr_disciplina import calcular_lqr, jacobianas_lqr, simular_lqr_disciplina
from mpc.tanque_disciplina import CONDICAO_INICIAL, ENTRADAS_NOMINAIS, balancos


class TesteLQRTanque(unittest.TestCase):
    def test_jacobiana_no_ponto_arredondado(self):
        A, B = jacobianas_lqr()
        self.assertNotEqual(A[1, 0], 0.0)
        h = 1e-5
        for coluna, delta in enumerate(np.eye(2) * h):
            derivada = (balancos(CONDICAO_INICIAL + delta, ENTRADAS_NOMINAIS)
                        - balancos(CONDICAO_INICIAL - delta, ENTRADAS_NOMINAIS)) / (2 * h)
            np.testing.assert_allclose(A[:, coluna], derivada, rtol=1e-6, atol=1e-9)
        for coluna, delta in enumerate(np.eye(3) * h):
            derivada = (balancos(CONDICAO_INICIAL, ENTRADAS_NOMINAIS + delta)
                        - balancos(CONDICAO_INICIAL, ENTRADAS_NOMINAIS - delta)) / (2 * h)
            np.testing.assert_allclose(B[:, coluna], derivada, rtol=1e-6, atol=1e-9)

    def test_riccati_e_estabilidade(self):
        A, B, Q, R, P, K, polos = calcular_lqr()
        malha = A - B @ K
        np.testing.assert_allclose(P, malha.T @ P @ malha + Q + K.T @ R @ K, atol=1e-10)
        self.assertTrue(np.all(np.abs(polos) < 1))

    def test_ordem_de_registro_e_custo_acumulado(self):
        A, B, Q, R, P, K, _ = calcular_lqr()
        resultado = simular_lqr_disciplina()
        tempo = resultado["tempo"]
        sinais = np.array([serie["valores"] for serie in resultado["series"]]).T
        self.assertEqual(len(tempo), 50)
        np.testing.assert_allclose([tempo[0], tempo[-1]], [0.1, 5.0])
        malha = A - B @ K
        primeiro_estado = malha @ (np.array([3, 30]) - CONDICAO_INICIAL)
        primeiro_comando = -K @ primeiro_estado
        np.testing.assert_allclose(sinais[0, :2], primeiro_estado + CONDICAO_INICIAL)
        np.testing.assert_allclose(sinais[0, 2:5], primeiro_comando + ENTRADAS_NOMINAIS)
        self.assertAlmostEqual(sinais[0, 5], primeiro_estado @ Q @ primeiro_estado + primeiro_comando @ R @ primeiro_comando)
        estado_seguinte = malha @ (sinais[-1, :2] - CONDICAO_INICIAL)
        self.assertAlmostEqual(sinais[:, 5].sum(), primeiro_estado @ P @ primeiro_estado - estado_seguinte @ P @ estado_seguinte)
        np.testing.assert_allclose(sinais[-1, :2], CONDICAO_INICIAL, atol=1e-6)
