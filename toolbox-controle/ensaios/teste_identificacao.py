"""Identificação de sistemas (iddata, idproc, pem, idsim, compare) e sua conversão do MATLAB."""

import ast
import unittest

import numpy as np

import _identificacao as ident
from conversor import traduzir


def ensaio(tipo, parametros, Ts=0.1, N=600, ruido=0.0, semente=3):
    gerador = np.random.default_rng(semente)
    u = np.repeat(gerador.choice([-1.0, 1.0], N // 4 + 1), 4)[:N]
    verdadeiro = ident.idproc(tipo, **parametros)
    verdadeiro.Ts, verdadeiro.estimado = Ts, True
    y = ident._simular(verdadeiro, u, Ts) + ruido * gerador.standard_normal(N)
    return ident.iddata(y, u, Ts)


class ModelosDeProcesso(unittest.TestCase):
    def test_pem_recupera_parametros_de_sistemas_conhecidos(self):
        casos = {
            "P1": {"Kp": 0.41, "Tp1": 0.32},
            "P1D": {"Kp": 1.5, "Tp1": 2.0, "Td": 0.73},
            "P1Z": {"Kp": 1.2, "Tp1": 1.5, "Tz": -0.6},
            "P2U": {"Kp": 1.0, "Tw": 1.2, "Zeta": 0.35},
            "P0ID": {"Kp": 0.05, "Td": 0.35},
        }
        for tipo, parametros in casos.items():
            with self.subTest(tipo=tipo):
                modelo = ident.pem(ensaio(tipo, parametros, ruido=0.005), ident.idproc(tipo))
                for nome, valor in parametros.items():
                    self.assertAlmostEqual(modelo.parametros[nome], valor, delta=0.03 * abs(valor) + 0.02)
                self.assertGreater(modelo.ajuste_estimacao, 85)

    def test_atraso_fracionario_e_exato(self):
        dados = ensaio("P1D", {"Kp": 1.0, "Tp1": 0.8, "Td": 0.137})
        modelo = ident.pem(dados, "P1D")
        self.assertAlmostEqual(modelo.Td, 0.137, places=3)
        self.assertGreater(modelo.ajuste_estimacao, 99.9)

    def test_idsim_parte_do_repouso_e_segue_a_resposta_ao_degrau(self):
        modelo = ident.idproc("P1", Kp=2.0, Tp1=1.5)
        modelo.Ts, modelo.estimado = 0.1, True
        y = ident.idsim(np.ones(50), modelo).ravel()
        t = np.arange(50) * 0.1
        np.testing.assert_allclose(y, 2.0 * (1 - np.exp(-t / 1.5)), atol=1e-10)

    def test_compare_devolve_saidas_como_o_matlab(self):
        dados = ensaio("P1", {"Kp": 1.0, "Tp1": 0.5})
        modelo = ident.pem(dados, "P1")
        y = ident.compare(dados, modelo, saidas=1)
        y2, ajuste = ident.compare(dados, modelo, saidas=2)
        self.assertEqual(y.shape, (dados.N, 1))
        np.testing.assert_allclose(y, y2)
        self.assertAlmostEqual(ajuste, ident.ajuste(dados.y, y), places=10)
        self.assertGreater(ajuste, 99.9)

    def test_identificar_escolhe_a_melhor_estrutura(self):
        estimacao = ensaio("P1D", {"Kp": 1.0, "Tp1": 1.0, "Td": 0.6}, semente=1, ruido=0.01)
        validacao = ensaio("P1D", {"Kp": 1.0, "Tp1": 1.0, "Td": 0.6}, semente=2, ruido=0.01)
        resultado = ident.identificar(estimacao, ["P1", "P1D"], validacao=validacao)
        self.assertEqual(resultado.modelo.tipo, "P1D")
        self.assertEqual([tipo for tipo, _ in resultado.ranking], ["P1D", "P1"])
        self.assertEqual(resultado.simulacao.shape, (estimacao.N, 1))
        self.assertIn("Ajuste aos dados de validação", repr(resultado))

    def test_estruturas_invalidas_explicam_o_motivo(self):
        for tipo, trecho in (("P1U", "U"), ("P4", "inválida"), ("P1DD", "repete")):
            with self.subTest(tipo=tipo), self.assertRaisesRegex(ValueError, trecho):
                ident.idproc(tipo)


class ConversaoDaIdentificacao(unittest.TestCase):
    ESTIMACAO = (
        "Ts=.1;\nn=length(L_med);\nne=fix(0.8*n);\n"
        "ze = iddata(L_med(1:ne),Fi_med(1:ne),Ts);\n"
        "zv = iddata(L_med(ne+1:end),Fi_med(ne+1:end),Ts);\n"
        "% comentário entre as etapas\n"
        "estrutura = idproc('P1');\n"
        "Modelo_estimado = pem(ze,estrutura);\n"
        "yest=idsim(Fi_med(1:ne),Modelo_estimado);\n"
        "figure(1)\nplot(yest(1:end-1),'r.-')\nhold on\nlegend('Exp','Pred')\n"
        "figure(2)\ncompare(zv,Modelo_estimado)\n"
    )

    def test_cadeia_vira_uma_chamada_unica(self):
        codigo, pendencias, _ = traduzir(self.ESTIMACAO, {}, externas={"L_med", "Fi_med"})
        self.assertEqual(pendencias, [])
        self.assertEqual(codigo.count("_ident.identificar("), 1)
        for trecho in ("Modelo_estimado = _identificacao.modelo", "yest = _identificacao.simulacao",
                       "zv = _identificacao.validacao", "estrutura='P1'",
                       "_ident.compare(zv, Modelo_estimado, nomes=['Modelo_estimado'])",
                       "_matlab.legenda('Exp', 'Pred')", "import _identificacao as _ident"):
            self.assertIn(trecho, codigo)
        self.assertNotIn("_ident.pem(", codigo)
        ast.parse(codigo)

    def test_fora_da_cadeia_cada_funcao_tem_equivalente(self):
        texto = ("ze = iddata(y,u,0.1);\nm = pem(ze, idproc('P1D'));\n"
                 "[~, ajuste] = compare(ze, m);\np = getpvec(m);\n")
        codigo, pendencias, _ = traduzir(texto, {}, externas={"y", "u"})
        self.assertEqual(pendencias, [])
        self.assertIn("m = _ident.pem(ze, _ident.idproc('P1D'))", codigo)
        self.assertIn("_, ajuste = _ident.compare(ze, m, saidas=2)", codigo)
        self.assertIn("p = _ident.getpvec(m)", codigo)

    def test_variavel_de_fora_sem_origem_continua_pendente(self):
        _, pendencias, _ = traduzir(self.ESTIMACAO, {})
        self.assertTrue(any("L_med" in p["motivo"] for p in pendencias))

    def test_codigo_gerado_roda_com_dados_sinteticos(self):
        dados = ensaio("P1", {"Kp": 0.4, "Tp1": 0.3}, N=500, ruido=0.01)
        codigo, _, _ = traduzir(self.ESTIMACAO, {}, externas={"L_med", "Fi_med"})
        import matplotlib

        matplotlib.use("Agg")
        espaco = {"L_med": dados.y.reshape(-1, 1), "Fi_med": dados.u.reshape(-1, 1), "__name__": "teste"}
        exec(compile(codigo, "<estimacao>", "exec"), espaco)
        modelo = espaco["Modelo_estimado"]
        self.assertAlmostEqual(modelo.Kp, 0.4, delta=0.02)
        self.assertAlmostEqual(modelo.Tp1, 0.3, delta=0.03)
        self.assertEqual(espaco["yest"].shape, (400, 1))


if __name__ == "__main__":
    unittest.main()
