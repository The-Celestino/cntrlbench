import unittest

import numpy as np
from scipy.integrate import solve_ivp

from mpc.interface import simular_mpc
from mpc.tanque_disciplina import (
    ENTRADAS_NOMINAIS,
    LIMITES_INFERIORES,
    LIMITES_SUPERIORES,
    PERIODO,
    balancos,
    modelo_discreto,
    montar_previsao,
    simular_caso,
)


class TesteTanqueDisciplina(unittest.TestCase):
    def test_equilibrio_e_jacobianas_conferem_com_os_balancos(self):
        x0, A, B, _, _ = modelo_discreto()
        np.testing.assert_allclose(balancos(x0, ENTRADAS_NOMINAIS), [0, 0], atol=1e-12)
        h = 1e-5
        for indice, direcao in enumerate(np.eye(2) * h):
            aproximacao = (balancos(x0 + direcao, ENTRADAS_NOMINAIS)
                           - balancos(x0 - direcao, ENTRADAS_NOMINAIS)) / (2 * h)
            np.testing.assert_allclose(A[:, indice], aproximacao, atol=1e-8, rtol=1e-7)
        for indice, direcao in enumerate(np.eye(3) * h):
            aproximacao = (balancos(x0, ENTRADAS_NOMINAIS + direcao)
                           - balancos(x0, ENTRADAS_NOMINAIS - direcao)) / (2 * h)
            np.testing.assert_allclose(B[:, indice], aproximacao, atol=1e-8, rtol=1e-7)

    def test_retencao_de_ordem_zero_confere_com_integracao_linear(self):
        _, A, B, Ad, Bd = modelo_discreto()
        x = np.array([0.11, -1.35])
        u = np.array([2.0, 8.0, 3.0])
        resposta = solve_ivp(lambda t, estado: A @ estado + B @ u, (0, PERIODO),
                             x, rtol=1e-11, atol=1e-12)
        np.testing.assert_allclose(Ad @ x + Bd @ u, resposta.y[:, -1], rtol=1e-10, atol=1e-10)

    def test_previsao_repete_ultimo_comando_e_inclui_perturbacao(self):
        _, _, _, A, B = modelo_discreto()
        x0 = np.array([0.05, 0.4])
        comandos = np.array([[1.0, -3.0], [-2.0, 1.5]])
        horizonte = 5
        livre, influencia = montar_previsao(A, B[:, [0, 2]], horizonte, 2)
        _, influencia_dist = montar_previsao(A, B[:, [1]], horizonte, 1)
        delta_ti = 8
        previsao = livre @ x0 + influencia @ comandos.ravel() + influencia_dist[:, 0] * delta_ti
        atual = x0
        recur = []
        for passo in range(horizonte):
            vazao, vapor = comandos[min(passo, 1)]
            atual = A @ atual + B @ [vazao, delta_ti, vapor]
            recur.extend(atual)
        np.testing.assert_allclose(previsao, recur, atol=1e-12)

    def test_referencia_inviavel_acende_limites_nos_dois_controles(self):
        referencias = np.tile([10.0, 150.0], (10, 1))
        resultados = simular_caso(referencias, np.full(len(referencias), 40.0))
        for _, comandos in resultados.values():
            self.assertTrue(np.all(comandos >= LIMITES_INFERIORES))
            self.assertTrue(np.all(comandos <= LIMITES_SUPERIORES))
            self.assertTrue(np.any(np.isclose(comandos, LIMITES_SUPERIORES, atol=1e-7)))

    def test_feedforward_muda_acao_na_mostra_da_perturbacao(self):
        resultado = simular_mpc()
        tempo = np.asarray(resultado["tempo"])
        self.assertEqual(len(tempo), 1001)
        self.assertAlmostEqual(tempo[-1], 100.0)
        series = {serie["nome"]: np.array(serie["valores"]) for serie in resultado["series"]}
        vapor_reativo = series["Vazão de vapor · MPC sem feedforward"]
        vapor_antecipativo = series["Vazão de vapor · MPC com feedforward"]
        np.testing.assert_allclose(vapor_reativo[:800], vapor_antecipativo[:800], atol=1e-10)
        self.assertLess(vapor_antecipativo[800], vapor_reativo[800])
        metricas = [m["valor"] for m in resultado["metricas"] if m["nome"].startswith("Erro absoluto")]
        self.assertEqual(len(metricas), 2)
        self.assertLess(metricas[1], metricas[0] * 0.2)

    def test_rejeita_entrada_incompleta(self):
        with self.assertRaisesRegex(ValueError, "cada instante"):
            simular_caso([[2, 45], [2, 45]], [40])
        with self.assertRaisesRegex(ValueError, "finitos"):
            simular_caso([[2, 45], [2, 45]], [40, np.nan])

    def test_perturbacao_precisa_ocorrer_antes_do_fim(self):
        with self.assertRaisesRegex(ValueError, "durante o ensaio"):
            simular_mpc({"passo_perturbacao": 1000})
        resultado = simular_mpc({"passos": 12, "passo_perturbacao": 10})
        self.assertEqual(sum("Erro absoluto integrado" in item["nome"]
                             for item in resultado["metricas"]), 2)
