import unittest

import numpy as np

if __package__:
    from .mpc import calcular_mpc, prever
    from .tanque import simular_tanque
else:
    from mpc import calcular_mpc, prever
    from tanque import simular_tanque


class TesteMPC(unittest.TestCase):
    def test_previsao_coincide_com_recorrencia(self):
        A = np.array([[0.8, 0.1], [0, 0.5]])
        B = np.array([0.2, 0.5])
        C = np.array([1.0, 0.5])
        estado = np.array([2.0, -1.0])
        comandos = [0.3, -0.1, 0.9]
        livre, influencia = prever(A, B, C, estado, len(comandos))
        esperado = []
        for comando in comandos:
            estado = A @ estado + B * comando
            esperado.append(C @ estado)
        np.testing.assert_allclose(livre + influencia @ comandos, esperado)

    def test_limites_saturam_com_referencia_inalcancavel(self):
        for referencia, limite in ((50, 0.8), (-50, -0.3)):
            plano, _ = calcular_mpc(
                [[0]], [1], [1], [0], [referencia] * 5, 0, (-0.3, 0.8), 0,
            )
            np.testing.assert_allclose(plano, limite)

    def test_peso_de_variacao_no_primeiro_comando(self):
        plano, _ = calcular_mpc([[0]], [1], [1], [0], [1], 0, (-10, 10), 1)
        np.testing.assert_allclose(plano, [0.5])

    def test_tanque_segue_referencia_com_atuacao_limitada(self):
        linhas = simular_tanque()
        self.assertTrue(all(0 <= linha[3] <= 1 for linha in linhas))
        self.assertAlmostEqual(linhas[-1][1], 40.0, delta=0.02)


if __name__ == "__main__":
    unittest.main()
