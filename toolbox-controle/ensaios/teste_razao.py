"""Confere a página do Exemplo 1 de controle de razão contra o notebook de origem."""

from pathlib import Path
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/03_razao_limites_cruzados/toolbox.ipynb"


def gerador():
    sys.path.insert(0, str(RAIZ / "estudos"))
    try:
        import gerar_razao
    finally:
        sys.path.pop(0)
    return gerar_razao


@unittest.skipUnless(NOTEBOOK.is_file(), "notebook de controle de razão disponível só no repositório")
class TesteRazao(unittest.TestCase):
    def test_dados_da_pagina_seguem_o_notebook(self):
        modulo = gerador()
        gravados, novos = modulo.ler_dados_gravados(), modulo.montar_dados()
        # A identificação usa otimização numérica: mudanças de plataforma alteram os últimos dígitos.
        tolerancia = {"IAE_combustivel": 1e-3, "falta_ar_max": 1e-3, "tempo_falta_ar": 0.2,
                      "excesso_ar_max": 1e-3, "variacao_comandos": 0.05}
        self.assertEqual(set(gravados["estrategias"]), set(novos["estrategias"]))
        for chave, estrategia in novos["estrategias"].items():
            for nome, valor in estrategia["metricas"].items():
                self.assertAlmostEqual(gravados["estrategias"][chave]["metricas"][nome], valor,
                                       delta=tolerancia[nome], msg=f"{chave}: {nome}")
            for sinal in ("F_c", "F_a", "u_c", "u_a"):
                diferenca = max(abs(a - b) for a, b in zip(gravados["estrategias"][chave][sinal], estrategia[sinal]))
                self.assertLess(diferenca, 1e-2, msg=f"{chave}: {sinal}")
        for canal, pi in novos["controladores"].items():
            self.assertAlmostEqual(gravados["controladores"][canal]["Kc"], pi["Kc"], delta=1e-4)
            self.assertAlmostEqual(gravados["controladores"][canal]["Ti"], pi["Ti"], delta=1e-4)

    def test_so_os_limites_cruzados_evitam_a_falta_de_ar(self):
        dados = gerador().ler_dados_gravados()
        estrategias = dados["estrategias"]
        for chave in ("limites_cruzados", "duplo_limite"):
            self.assertEqual(estrategias[chave]["falta_ar"], [])
            self.assertEqual(estrategias[chave]["metricas"]["tempo_falta_ar"], 0.0)
        for chave in ("paralelo", "razao_simples"):
            self.assertGreater(estrategias[chave]["metricas"]["tempo_falta_ar"], 0.0)
        self.assertGreater(estrategias["limites_cruzados"]["metricas"]["IAE_combustivel"],
                           estrategias["paralelo"]["metricas"]["IAE_combustivel"])
        self.assertLess(estrategias["duplo_limite"]["metricas"]["excesso_ar_max"],
                        estrategias["limites_cruzados"]["metricas"]["excesso_ar_max"])

    def test_series_tem_o_mesmo_tamanho(self):
        dados = gerador().ler_dados_gravados()
        n = len(dados["D"])
        self.assertAlmostEqual((n - 1) * dados["passo"], dados["tempo_final"], places=6)
        for estrategia in dados["estrategias"].values():
            for sinal in ("F_c", "F_a", "r_c", "r_a", "u_c", "u_a"):
                self.assertEqual(len(estrategia[sinal]), n)


if __name__ == "__main__":
    unittest.main()
