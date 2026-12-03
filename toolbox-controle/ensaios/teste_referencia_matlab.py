"""Validação da conversão de identificacao_sistemas contra uma referência gerada no MATLAB.

Para criar a referência, rode ensaios/identificacao/referencia_matlab.m no MATLAB.
Ele grava ensaios/identificacao/referencia_identificacao.mat. Sem esse arquivo,
estes testes são pulados (os testes sem MATLAB ficam em teste_simulink.py).

O que se compara:
1. pem em Python com os MESMOS dados do MATLAB: parâmetros e ajustes devem coincidir
   (valida a identificação, estratégia B1/B3);
2. o tanque convertido, com a MESMA entrada Fi do MATLAB, deve seguir o L medido no
   Simulink, a menos do ruído de medição (valida a S-function e a integração, A3);
3. o ensaio Python completo (com o seu próprio sorteio aleatório) deve levar a um
   modelo P1 compatível com o do MATLAB (valida o diagrama inteiro, A3).
"""

from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np

import _identificacao as ident

PASTA = Path(__file__).with_name("identificacao")
REFERENCIA = PASTA / "referencia_identificacao.mat"
sys.path.insert(0, str(PASTA))
import apoio  # noqa: E402

TOLERANCIAS = {"Kp": 0.02, "Tp1": 0.03}   # relativas, para o P1


@unittest.skipUnless(REFERENCIA.exists(), "Sem referência MATLAB: rode ensaios/identificacao/referencia_matlab.m.")
class ReferenciaMatlab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from scipy.io import loadmat

        cls.ref = loadmat(REFERENCIA, simplify_cells=True)
        cls.L = np.asarray(cls.ref["L_med"], float).reshape(-1)
        cls.Fi = np.asarray(cls.ref["Fi_med"], float).reshape(-1)
        cls.ne = int(cls.ref["ne"])
        cls.ze = ident.iddata(cls.L[:cls.ne], cls.Fi[:cls.ne], 0.1)
        cls.zv = ident.iddata(cls.L[cls.ne:], cls.Fi[cls.ne:], 0.1)
        cls.pasta = tempfile.TemporaryDirectory()
        cls.destino = Path(cls.pasta.name)
        cls.relatorio = apoio.converter_material(cls.destino)

    @classmethod
    def tearDownClass(cls):
        cls.pasta.cleanup()

    def test_dados_do_ensaio_tem_o_mesmo_formato(self):
        ensaio = apoio.ensaio_python(self.destino)
        self.assertEqual(ensaio.L_med.size, self.L.size)
        self.assertEqual(int(np.trunc(0.8 * ensaio.L_med.size)), self.ne)
        np.testing.assert_array_equal(np.unique(self.Fi), np.unique(ensaio.Fi_med))

    def test_pem_python_reproduz_o_matlab_com_os_mesmos_dados(self):
        """P1 compara parâmetro a parâmetro. Nas estruturas com folga (P2, P1Z, P2U num processo
        de primeira ordem), parâmetros diferentes podem dar o mesmo modelo; ali compara-se a resposta."""
        for tipo, matlab in self.ref["modelos"].items():
            with self.subTest(estrutura=tipo):
                modelo = ident.pem(self.ze, tipo)
                if tipo == "P1":
                    for nome in modelo.nomes_parametros:
                        esperado, obtido = float(matlab[nome]), modelo.parametros[nome]
                        limite = TOLERANCIAS.get(nome, 0.05) * abs(esperado) + 1e-3
                        self.assertAlmostEqual(obtido, esperado, delta=limite, msg=nome)
                do_matlab = ident.idproc(tipo, **{n: float(matlab[n]) for n in modelo.nomes_parametros})
                do_matlab.Ts, do_matlab.estimado = 0.1, True
                resposta_python = ident.idsim(self.zv.u, modelo).ravel()
                resposta_matlab = ident.idsim(self.zv.u, do_matlab).ravel()
                desvio = np.sqrt(np.mean((resposta_python - resposta_matlab) ** 2))
                self.assertLess(desvio, 0.02 * np.std(self.zv.y), msg="resposta dinâmica")
                _, ajuste = ident.compare(self.zv, modelo, grafico=False)
                self.assertAlmostEqual(ajuste, float(matlab["ajuste_validacao"]), delta=1.0)

    def test_idsim_python_reproduz_a_simulacao_do_matlab(self):
        modelo = ident.pem(self.ze, "P1")
        yest = ident.idsim(self.Fi[:self.ne], modelo).ravel()
        referencia = np.asarray(self.ref["yest_P1"], float).reshape(-1)
        self.assertLess(np.sqrt(np.mean((yest - referencia) ** 2)), 0.01)

    def test_tanque_convertido_segue_o_simulink_com_a_mesma_entrada(self):
        from scipy.integrate import solve_ivp

        sys.path.insert(0, str(self.destino))
        try:
            modulo = __import__(apoio.modulo_gerado(self.relatorio, "tanque.m")[:-3])
        finally:
            sys.path.remove(str(self.destino))
        parametros = (1e3, 4.18, np.pi * 0.5 ** 2, 7.0, 2.257e4)
        x = np.array([2.0408, 45.4])
        L = [x[0]]
        for k in range(self.L.size - 1):
            u = np.array([10.0 + self.Fi[k], 40.0, 10.0])
            solucao = solve_ivp(lambda t, xi: np.ravel(modulo.tanque(t, xi.reshape(-1, 1), u.reshape(-1, 1), 1.0,
                                                                     *parametros)),
                                (0.0, 0.1), x, rtol=1e-8, atol=1e-10)
            x = solucao.y[:, -1]
            L.append(x[0])
        diferenca = (np.array(L) - 2.0408) - self.L   # sobra só o ruído de medição (variância 1e-3)
        self.assertLess(abs(diferenca.mean()), 0.01)
        self.assertLess(diferenca.std(), 0.045)

    def test_ensaio_python_leva_a_um_modelo_compativel(self):
        ensaio = apoio.ensaio_python(self.destino)
        L, Fi = ensaio.L_med.ravel(), ensaio.Fi_med.ravel()
        ne = int(np.trunc(0.8 * L.size))
        modelo = ident.pem(ident.iddata(L[:ne], Fi[:ne], 0.1), "P1")
        matlab = self.ref["modelos"]["P1"]
        self.assertAlmostEqual(modelo.Kp, float(matlab["Kp"]), delta=0.05 * abs(float(matlab["Kp"])))
        self.assertAlmostEqual(modelo.Tp1, float(matlab["Tp1"]), delta=0.08 * abs(float(matlab["Tp1"])))
        _, ajuste = ident.compare(ident.iddata(L[ne:], Fi[ne:], 0.1), modelo, grafico=False)
        self.assertAlmostEqual(ajuste, float(matlab["ajuste_validacao"]), delta=4.0)


if __name__ == "__main__":
    unittest.main()
