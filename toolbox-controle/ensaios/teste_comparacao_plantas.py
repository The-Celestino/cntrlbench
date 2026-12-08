"""Confere as duas plantas sob as mesmas condições de malha fechada."""

import unittest

import numpy as np

from controle import simular
from mpc.comparacao import simular_comparacao
from mpc.tanque_disciplina import LIMITES_INFERIORES, LIMITES_SUPERIORES, modelo_discreto
from servidor import simular as simular_api


def _series(resultado):
    return {sinal["nome"]: np.asarray(sinal["valores"]) for sinal in resultado["series"]}


class ComparacaoPlantas(unittest.TestCase):
    def test_dois_modelos_conservam_o_equilibrio_e_respeitam_o_periodo(self):
        equilibrio, *_ = modelo_discreto()
        opcoes = {"duracao": 2., "nivel_inicial": equilibrio[0], "temperatura_inicial": equilibrio[1],
                  "perturbacao_c": 0, "degrau_nivel": 0, "degrau_temperatura": 0,
                  "ruido_nivel": 0, "ruido_temperatura": 0}
        for estrategia in ("lqr", "lqi", "mpc"):
            with self.subTest(estrategia=estrategia):
                resultado = simular_comparacao(estrategia, opcoes)
                sinais = _series(resultado)
                np.testing.assert_allclose(np.diff(resultado["tempo"]), .1)
                for planta in ("Planta linear", "Planta não linear"):
                    np.testing.assert_allclose(sinais[f"Nível · {planta}"], equilibrio[0], atol=1e-8)
                    np.testing.assert_allclose(sinais[f"Temperatura · {planta}"], equilibrio[1], atol=1e-8)

    def test_repitibilidade_diferenca_de_modelo_e_limites(self):
        opcoes = {"duracao": 4., "perturbacao_c": 12., "semente": 99}
        for estrategia in ("lqr", "lqi", "mpc"):
            with self.subTest(estrategia=estrategia):
                resultado = simular_comparacao(estrategia, opcoes)
                self.assertEqual(resultado, simular_api({
                    "ferramenta": estrategia, "modo": "comparacao", "parametros": opcoes,
                }))
                sinais = _series(resultado)
                alternativo = _series(simular_comparacao(estrategia, {**opcoes, "semente": 17}))
                self.assertFalse(np.array_equal(sinais["Ruído do termômetro"], alternativo["Ruído do termômetro"]))
                self.assertGreater(np.max(np.abs(sinais["Temperatura · Planta linear"]
                                                 - sinais["Temperatura · Planta não linear"])), 1e-3)
                for planta in ("Planta linear", "Planta não linear"):
                    for i, comando in enumerate(("Vazão de alimentação", "Vazão de vapor")):
                        valores = sinais[f"{comando} · {planta}"]
                        self.assertTrue(np.all(valores >= LIMITES_INFERIORES[i] - 1e-7))
                        self.assertTrue(np.all(valores <= LIMITES_SUPERIORES[i] + 1e-7))

    def test_mpc_aplica_o_incremento_medido_sem_antecipar_o_degrau(self):
        opcoes = {"duracao": 4., "ruido_nivel": 0, "ruido_temperatura": 0,
                  "degrau_nivel": 0, "degrau_temperatura": 0}
        base = _series(simular_comparacao("mpc", {**opcoes, "perturbacao_c": 0.}))
        carga = _series(simular_comparacao("mpc", {**opcoes, "perturbacao_c": 3.}))
        chave = "Vazão de vapor · Planta linear"
        np.testing.assert_allclose(base[chave][:20], carga[chave][:20], atol=1e-8)
        self.assertGreater(abs(base[chave][20] - carga[chave][20]), .1)
        self.assertGreater(abs(carga["Integral do erro de temperatura · Planta linear"][-1]), 1e-5)

    def test_ruido_branco_em_malhas_classicas_mantem_o_caso_sem_ruido(self):
        for estrategia in ("cascata", "feedforward", "smith", "faixa_dividida", "limite_cruzado", "seletivo"):
            with self.subTest(estrategia=estrategia):
                nominal = simular(estrategia, {})
                self.assertEqual(simular(estrategia, {"ruido": 0, "semente": 12}), nominal)
                opcoes = {"ruido": .05, "semente": 31}
                ruido = simular(estrategia, opcoes)
                self.assertEqual(ruido, simular(estrategia, opcoes))
                self.assertNotEqual(ruido["metricas"], nominal["metricas"])
                self.assertTrue(any("Ruído" in serie["nome"] for serie in ruido["series"]))
                with self.assertRaisesRegex(ValueError, "semente"):
                    simular(estrategia, {"semente": 1.5})


if __name__ == "__main__":
    unittest.main()
