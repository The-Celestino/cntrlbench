import unittest

import numpy as np

from plantas_protec import (
    ENTRADAS_REATOR, ENTRADAS_TROCADOR, YM, YS, YT, derivadas_reator, derivadas_trocador,
    ensaio_reator, ensaio_trocador, equilibrio_reator, equilibrio_trocador, saidas_trocador,
)


class PlantasProtec(unittest.TestCase):
    def test_equilibrios_e_degraus_nulos(self):
        for derivadas, equilibrio, entradas, ensaio in [
            (derivadas_reator, equilibrio_reator, ENTRADAS_REATOR, ensaio_reator),
            (derivadas_trocador, equilibrio_trocador, ENTRADAS_TROCADOR, ensaio_trocador),
        ]:
            inicial = equilibrio()
            np.testing.assert_allclose(derivadas(inicial, entradas), 0, atol=1e-8)
            tempo, estados = ensaio(0)
            np.testing.assert_allclose(estados, np.repeat(inicial[:, None], len(tempo), axis=1), atol=1e-7)

    def test_catalisador_converte_reagente_em_produto(self):
        tempo, estados = ensaio_reator(30)
        _, reducao = ensaio_reator(-30)
        self.assertGreater(estados[2, -1], estados[2, 0])
        self.assertLess(reducao[2, -1], reducao[2, 0])
        np.testing.assert_allclose(estados[1:4].sum(axis=0), 19.2, atol=1e-8)
        np.testing.assert_allclose(estados[0], 1, atol=1e-10)
        self.assertEqual(np.ptp(estados[2, tempo < 2]), 0)

    def test_troca_interna_conserva_energia_sem_vazao(self):
        estado = np.linspace(290, 380, 24)
        d_tubo, d_casco, d_metal = derivadas_trocador(estado, [0, 102, 0, 20]).reshape(3, 8)
        self.assertAlmostEqual(YT*d_tubo.sum() + YS*d_casco.sum() + YM*d_metal.sum(), 0, places=8)

    def test_degraus_do_trocador_respeitam_o_sentido_e_a_linearidade(self):
        tempo, estados = ensaio_trocador(15)
        _, inverso = ensaio_trocador(-15)
        for curva, espelho in zip(saidas_trocador(estados), saidas_trocador(inverso)):
            self.assertGreater(curva[-1], curva[0])
            self.assertEqual(np.ptp(curva[tempo < 30]), 0)
            np.testing.assert_allclose(curva + espelho, 2*curva[0], atol=2e-5)
