"""Confere a página do Exemplo 1 de controle de razão contra o notebook de origem."""

from pathlib import Path
import json
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/03_razao_limites_cruzados/toolbox.ipynb"
SITE = RAIZ / "toolbox-controle/site"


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
        self.assertEqual(gravados["padrao"], novos["padrao"])
        for canal, modelo in novos["modelos"].items():
            for chave, valor in modelo.items():
                self.assertAlmostEqual(gravados["modelos"][canal][chave], valor, delta=1e-4)
        for antigo, novo in zip(gravados["referencias"], novos["referencias"], strict=True):
            self.assertEqual(antigo["parametros"], novo["parametros"])
            for chave, estrategia in novo["estrategias"].items():
                for nome, valor in estrategia["metricas"].items():
                    self.assertAlmostEqual(antigo["estrategias"][chave]["metricas"][nome], valor,
                                           delta=tolerancia[nome], msg=f"{chave}: {nome}")

    def test_so_os_limites_cruzados_evitam_a_falta_de_ar_no_exemplo_1(self):
        estrategias = gerador().ler_dados_gravados()["referencias"][0]["estrategias"]
        for chave in ("limites_cruzados", "duplo_limite"):
            self.assertEqual(estrategias[chave]["metricas"]["tempo_falta_ar"], 0.0)
        for chave in ("paralelo", "razao_simples"):
            self.assertGreater(estrategias[chave]["metricas"]["tempo_falta_ar"], 0.0)
        self.assertGreater(estrategias["limites_cruzados"]["metricas"]["IAE_combustivel"],
                           estrategias["paralelo"]["metricas"]["IAE_combustivel"])

    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{simular}} from {json.dumps((SITE / "razao.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "razao-dados.js").as_uri())};
let metrica = 0, serie = 0;
for (const caso of DADOS.referencias) {{
  const sim = simular(caso.parametros);
  for (const [ch, ref] of Object.entries(caso.estrategias)) {{
    for (const [n, v] of Object.entries(ref.metricas)) metrica = Math.max(metrica, Math.abs(sim.resultados[ch].metricas[n] - v));
    for (const s of ["F_c", "F_a", "u_c", "u_a"]) ref[s].forEach((v, i) => {{
      serie = Math.max(serie, Math.abs(sim.resultados[ch][s][i * DADOS.amostragem_referencia] - v));
    }});
  }}
}}
console.log(JSON.stringify({{metrica, serie}}));
"""
        saida = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True,
                               timeout=120, check=True)
        diferencas = json.loads(saida.stdout)
        self.assertLess(diferencas["metrica"], 1e-6)
        self.assertLess(diferencas["serie"], 1e-6)


if __name__ == "__main__":
    unittest.main()
