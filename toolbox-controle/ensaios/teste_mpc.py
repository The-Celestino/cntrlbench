"""Confere o laboratório de MPC no tanque aquecido contra o notebook de origem."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "docs/downloads/notebooks/mpc-visao-geral.ipynb"
SITE = RAIZ / "toolbox-controle/site"
ARQUIVOS = ("mpc.js", "mpc-dados.js", "mpc.css")


def ler_dados():
    texto = (SITE / "mpc-dados.js").read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


class TesteMpc(unittest.TestCase):
    @unittest.skipUnless(NOTEBOOK.is_file(), "notebook do MPC disponível só no repositório")
    def test_dados_do_laboratorio_seguem_o_notebook(self):
        sys.path.insert(0, str(RAIZ / "estudos"))
        try:
            from gerar_mpc import ler_dados_gravados, montar_dados
        finally:
            sys.path.pop(0)
        gravados, novos = ler_dados_gravados(), montar_dados()
        self.assertEqual(gravados["padrao"], novos["padrao"])
        self.assertEqual(gravados["control"], novos["control"])
        for antigo, novo in zip(gravados["referencias"], novos["referencias"], strict=True):
            self.assertEqual(antigo["nome"], novo["nome"])
            for versao, dados in novo["versoes"].items():
                for chave, valor in dados["metricas"].items():
                    if isinstance(valor, float):
                        self.assertAlmostEqual(antigo["versoes"][versao]["metricas"][chave], valor,
                                               delta=1e-8 * max(1, abs(valor)))
                    else:
                        self.assertEqual(antigo["versoes"][versao]["metricas"][chave], valor)

    def test_caso_padrao_bate_com_o_estudo(self):
        padrao = ler_dados()["referencias"][0]["versoes"]
        # Tabela de desempenho da seção 4.2 do notebook.
        self.assertAlmostEqual(padrao["MPC"]["metricas"]["iae_T_apos_Ti"], 66.2416, delta=1e-4)
        self.assertAlmostEqual(padrao["IMPC"]["metricas"]["iae_T_apos_Ti"], 0.4620, delta=1e-4)
        self.assertAlmostEqual(padrao["MPC-FF"]["metricas"]["iae_T_apos_Ti"], 0.0423, delta=1e-4)
        self.assertAlmostEqual(padrao["MPC-FF"]["metricas"]["pico_T_apos_Ti"], 0.2914, delta=1e-4)
        for a, b in zip(padrao["MPC-FF"]["K_ff"], [0.0079, -1.8419], strict=True):
            self.assertAlmostEqual(a, b, delta=1e-4)

    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{calcular, PARAMETROS, VERSOES}} from {json.dumps((SITE / "mpc.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "mpc-dados.js").as_uri())};
const rel = (a, b) => Math.abs(a - b) / Math.max(1, Math.abs(b));
let modelo = 0, serie = 0, metricas = 0, contagens = 0;
for (const ref of DADOS.referencias) {{
  const r = calcular(ref.parametros);
  ["xs", "Ad", "Bd"].forEach(k => r.modelo[k].flat().forEach((v, i) => {{ modelo = Math.max(modelo, rel(v, ref[k][i])); }}));
  for (const v of VERSOES) {{
    const res = r.resultados[v], esperado = ref.versoes[v];
    modelo = Math.max(modelo, rel(r.controladores[v].raio, esperado.raio));
    for (const [s, valores] of Object.entries(esperado.series))
      valores.forEach((x, i) => {{ serie = Math.max(serie, rel(res[s][i * DADOS.salto], x)); }});
    for (const [k, x] of Object.entries(esperado.metricas)) {{
      if (k.startsWith("amostras")) {{ if (x !== res.metricas[k]) contagens++; }}
      else if (x !== null) metricas = Math.max(metricas, rel(res.metricas[k], x));
    }}
  }}
}}
console.log(JSON.stringify({{modelo, serie, metricas, contagens, campos: Object.keys(PARAMETROS)}}));
"""
        saida = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True,
                               timeout=600, check=True)
        r = json.loads(saida.stdout)
        self.assertLess(r["modelo"], 1e-9)
        self.assertLess(r["serie"], 1e-8)
        self.assertLess(r["metricas"], 1e-7)
        self.assertEqual(r["contagens"], 0)
        # Todas as entradas das células de parâmetros do notebook (seções 3.1, 4.1, 4.2, 6.2 e 7.1).
        self.assertEqual(r["campos"], ["rho", "Cp", "raio", "kv", "lam", "Fi_ss", "Ti_ss", "Fv_ss", "TS",
                                       "w_L", "w_T", "w_Fi", "w_Fv", "NP", "NC",
                                       "duracao", "L0", "T0", "t_L", "r_L", "t_T", "r_T", "t_Ti", "Ti_degrau",
                                       "planta", "restricoes", "u_min_Fi", "u_max_Fi", "u_min_Fv", "u_max_Fv",
                                       "du_min_Fi", "du_max_Fi", "du_min_Fv", "du_max_Fv",
                                       "y_min_L", "y_max_L", "y_min_T", "y_max_T"])
        self.assertEqual(sorted(r["campos"]), sorted(ler_dados()["padrao"]))

    def test_site_e_toolbox_usam_os_mesmos_arquivos(self):
        docs = RAIZ / "docs"
        if docs.is_dir():
            for nome in ARQUIVOS:
                self.assertEqual((SITE / nome).read_bytes(), (docs / nome).read_bytes(), msg=nome)
            pagina = (docs / "assuntos/mpc-visao-geral.html").read_text(encoding="utf-8")
            self.assertIn("data-laboratorio-mpc", pagina)
            self.assertIn('href="../mpc.css', pagina)
            self.assertIn('from "../mpc.js', pagina)
            self.assertIn('href="#laboratorio-mpc"', pagina)
        sys.path.insert(0, str(RAIZ / "toolbox-controle"))
        try:
            from servidor import PAGINAS
        finally:
            sys.path.pop(0)
        for nome in ARQUIVOS:
            self.assertEqual(PAGINAS[f"/{nome}"][0], f"site/{nome}")
        self.assertIn('href="/mpc.css"', (SITE / "index.html").read_text(encoding="utf-8"))
        self.assertIn('tipo:"mpc"', (SITE / "ferramentas.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
