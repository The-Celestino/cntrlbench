"""Confere as duas plantas sob as mesmas condições de malha fechada."""

import unittest

import numpy as np

from controle import simular
from mpc.comparacao import (
    ESCALA_ALIMENTACAO, ESCALA_COMANDO, ESCALA_ESTADO, MAXIMO, MINIMO,
    _controlador_preditivo, _integrar_limitado, simular_comparacao,
)
from mpc.tanque_disciplina import LIMITES_INFERIORES, LIMITES_SUPERIORES, PERIODO, modelo_discreto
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

    def test_protecao_integral_preserva_o_atuador_livre_e_permite_sair_do_limite(self):
        sensibilidade = np.array([[2., -.4], [.6, 1.5]])
        comando = np.array([0., MINIMO[1]])
        integral = np.array([.3, -.5])
        erro = np.array([.2, -2.])
        proibido = sensibilidade @ (PERIODO * erro)
        self.assertLess(proibido[1], 0.)
        aplicado = _integrar_limitado(integral, erro, comando, sensibilidade)
        np.testing.assert_allclose(sensibilidade @ (aplicado - integral), [proibido[0], 0.], atol=1e-14)
        np.testing.assert_allclose(
            _integrar_limitado(integral, -erro, comando, sensibilidade), integral - PERIODO * erro,
        )

    def test_sensibilidade_do_primeiro_comando_mpc_e_integral_quando_comando_e_interior(self):
        _, _, _, ad, bd = modelo_discreto()
        a = ad * ESCALA_ESTADO[None, :] / ESCALA_ESTADO[:, None]
        b = bd[:, [0, 2]] * ESCALA_COMANDO[None, :] / ESCALA_ESTADO[:, None]
        d = bd[:, 1] * ESCALA_ALIMENTACAO / ESCALA_ESTADO
        calcular, sensibilidade = _controlador_preditivo(a, b, d, 15, 1.)
        repouso = np.zeros(2)
        h = 1e-5
        numerica = np.column_stack([
            (calcular(repouso, repouso, eta, repouso, 0., 0.)
             - calcular(repouso, repouso, -eta, repouso, 0., 0.)) / (2 * h)
            for eta in h * np.eye(2)
        ])
        np.testing.assert_allclose(sensibilidade, numerica, atol=1e-12)
        # Neste caso o segundo movimento restringe o plano, e ambos os comandos
        # do primeiro movimento ficam estritamente no interior da faixa.
        medicao, alvo, integral, anterior = (
            np.array([-0.90721334, 1.43353556]), np.array([-0.82065581, -1.81040869]),
            np.array([-0.41446985, 1.65308067]), np.array([-0.72191984, 3.34503799]),
        )
        aplicado = calcular(medicao, alvo, integral, anterior, -.50288385, -.82795908)
        self.assertTrue(np.all(aplicado > MINIMO + 1e-5) and np.all(aplicado < MAXIMO - 1e-5))
        np.testing.assert_allclose(
            _integrar_limitado(integral, alvo - medicao, aplicado, sensibilidade),
            integral + PERIODO * (alvo - medicao),
        )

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
