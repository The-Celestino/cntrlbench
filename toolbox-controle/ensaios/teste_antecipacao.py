"""Confere o laboratório de antecipação contra o notebook de origem."""

from pathlib import Path
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/02_antecipacao/toolbox.ipynb"


@unittest.skipUnless(NOTEBOOK.is_file(), "notebook de antecipação disponível só no repositório")
class TesteAntecipacao(unittest.TestCase):
    def test_dados_do_laboratorio_seguem_o_notebook(self):
        sys.path.insert(0, str(RAIZ / "estudos"))
        try:
            from gerar_antecipacao import ler_dados_gravados, montar_dados
        finally:
            sys.path.pop(0)
        gravados, novos = ler_dados_gravados(), montar_dados()
        # O ajuste usa otimização numérica. Mudanças de plataforma podem alterar os
        # últimos dígitos, sobretudo na soma de diferenças do comando.
        tolerancia = {"IAE": 2e-6, "maior_desvio": 2e-7,
                      "erro_final": 1e-7, "variacao_comando": 8e-5}
        self.assertEqual(set(gravados["compensadores"]), set(novos["compensadores"]))
        for rotulo, bloco in novos["compensadores"].items():
            self.assertAlmostEqual(gravados["compensadores"][rotulo]["F0"], bloco["F0"], delta=2e-7)
            self.assertEqual(gravados["compensadores"][rotulo]["atraso"], bloco["atraso"])
        for antigo, novo in zip(gravados["referencias"], novos["referencias"], strict=True):
            for nome, cenario in novo["cenarios"].items():
                for chave, valor in cenario["metricas"].items():
                    self.assertAlmostEqual(antigo["cenarios"][nome]["metricas"][chave], valor,
                                           delta=tolerancia[chave])

    def test_antecipacao_reduz_o_iae_no_caso_nominal(self):
        sys.path.insert(0, str(RAIZ / "estudos"))
        try:
            from gerar_antecipacao import ler_dados_gravados
        finally:
            sys.path.pop(0)
        cenarios = ler_dados_gravados()["referencias"][0]["cenarios"]
        self.assertLess(cenarios["PI + antecipação"]["metricas"]["IAE"], cenarios["Só PI"]["metricas"]["IAE"])
        self.assertLess(abs(cenarios["PI + antecipação"]["metricas"]["erro_final"]), 1e-3)


if __name__ == "__main__":
    unittest.main()
