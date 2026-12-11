"""Confere o laboratório de antecipação contra o notebook de origem."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/02_antecipacao/toolbox.ipynb"
SITE = RAIZ / "toolbox-controle/site"
ARQUIVOS = ("antecipacao.js", "antecipacao-dados.js", "antecipacao.css")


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


    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{simular, PARAMETROS}} from {json.dumps((SITE / "antecipacao.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "antecipacao-dados.js").as_uri())};
let metricas = 0, serie = 0;
for (const ref of DADOS.referencias) {{
  const sim = simular(ref.parametros);
  for (const [nome, r] of Object.entries(ref.cenarios)) {{
    const js = sim.resultados[nome];
    for (const [chave, valor] of Object.entries(r.metricas))
      metricas = Math.max(metricas, Math.abs(js.metricas[chave] - valor) / Math.max(1e-9, Math.abs(valor)));
    r.y.forEach((v, k) => {{ serie = Math.max(serie, Math.abs(js.y[40 * k] - v)); }});
    r.u.forEach((v, k) => {{ serie = Math.max(serie, Math.abs(js.u[40 * k] - v)); }});
  }}
}}
console.log(JSON.stringify({{metricas, serie, campos: Object.keys(PARAMETROS)}}));
"""
        saida = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True,
                               timeout=300, check=True)
        diferencas = json.loads(saida.stdout)
        self.assertLess(diferencas["metricas"], 1e-6)
        self.assertLess(diferencas["serie"], 1e-8)
        # Entradas do painel "Comparar as ações" do notebook, mais o ruído da medição.
        self.assertEqual(diferencas["campos"],
                         ["queda", "atraso_medida", "fator_ganho", "tempo_imc", "fator_ruido"])

    def test_site_e_toolbox_usam_os_mesmos_arquivos(self):
        for nome in ARQUIVOS:
            self.assertEqual((SITE / nome).read_bytes(), (RAIZ / "docs" / nome).read_bytes(), msg=nome)
        sys.path.insert(0, str(RAIZ / "toolbox-controle"))
        try:
            from servidor import PAGINAS
        finally:
            sys.path.pop(0)
        for nome in ARQUIVOS:
            self.assertEqual(PAGINAS[f"/{nome}"][0], f"site/{nome}")
        self.assertIn('href="/antecipacao.css"', (SITE / "index.html").read_text(encoding="utf-8"))
        self.assertIn('tipo:"antecipacao"', (SITE / "ferramentas.js").read_text(encoding="utf-8"))
        pagina = (RAIZ / "docs/assuntos/feedforward.html").read_text(encoding="utf-8")
        self.assertIn("data-laboratorio-antecipacao", pagina)
        self.assertIn('href="../antecipacao.css', pagina)
        self.assertIn('from "../antecipacao.js', pagina)


if __name__ == "__main__":
    unittest.main()
