"""Confere o laboratório de LQR no pêndulo invertido contra o notebook de origem."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "docs/downloads/notebooks/lqr.ipynb"
SITE = RAIZ / "toolbox-controle/site"
ARQUIVOS = ("lqr.js", "lqr-dados.js", "lqr.css")


def ler_dados():
    texto = (SITE / "lqr-dados.js").read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


class TesteLqr(unittest.TestCase):
    @unittest.skipUnless(NOTEBOOK.is_file(), "notebook do LQR disponível só no repositório")
    def test_dados_do_laboratorio_seguem_o_notebook(self):
        sys.path.insert(0, str(RAIZ / "estudos"))
        try:
            from gerar_lqr import ler_dados_gravados, montar_dados
        finally:
            sys.path.pop(0)
        gravados, novos = ler_dados_gravados(), montar_dados()
        self.assertEqual(gravados["padrao"], novos["padrao"])
        for antigo, novo in zip(gravados["referencias"], novos["referencias"], strict=True):
            self.assertEqual(antigo["nome"], novo["nome"])
            self.assertEqual("erro" in antigo, "erro" in novo)
            if "erro" in novo:
                continue
            for chave in ("riccati", "control"):
                for a, b in zip(antigo[chave]["K"], novo[chave]["K"], strict=True):
                    self.assertAlmostEqual(a, b, delta=1e-9 * max(1, abs(b)))
            self.assertEqual(antigo["varredura"]["limite"], novo["varredura"]["limite"])

    def test_caso_padrao_bate_com_o_estudo(self):
        padrao = ler_dados()["referencias"][0]
        K = padrao["riccati"]["K"]
        # Ganho contínuo do notebook e diferença para control.lqr (seção 4.2).
        for a, b in zip(K, [-4.4721, -3.8859, -23.3124, -2.8817], strict=True):
            self.assertAlmostEqual(a, b, delta=1e-4)
        self.assertLess(max(abs(a - b) for a, b in zip(K, padrao["control"]["K"])), 1e-9)
        self.assertEqual(padrao["varredura"]["limite"], 62.0)
        self.assertIn("não aparecem no custo", ler_dados()["referencias"][-1]["erro"])

    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{calcular, PARAMETROS}} from {json.dumps((SITE / "lqr.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "lqr-dados.js").as_uri())};
const rel = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]) / Math.max(1e-12, Math.abs(b[i]))));
const igual = (a, b) => (a === null ? Number.isNaN(b) || b === null : a === "inf" ? b === Infinity : Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)));
let ganhos = 0, passos = 0, serie = 0, tabelas = 0, limites = 0, erros = 0;
for (const ref of DADOS.referencias) {{
  const r = calcular(ref.parametros);
  if (ref.erro) {{ if (!r.erro || !r.erro.includes("não aparecem no custo")) erros++; continue; }}
  ganhos = Math.max(ganhos, rel(r.riccati.K.flat(), ref.riccati.K), rel(r.control.K.flat(), ref.control.K));
  passos = Math.max(passos, Math.abs(r.riccati.passos - ref.riccati.passos));
  const s = ref.planta_nao_linear;
  for (const [k, valores] of Object.entries(s.series)) {{
    valores.forEach((v, i) => {{ serie = Math.max(serie, Math.abs(r.naoLinear.mao[k][i * s.salto] - v)); }});
    for (const [m, v] of Object.entries(s.resumo[k])) if (m !== "diferenca" && !igual(v, r.naoLinear.resumo[k][m])) tabelas++;
  }}
  ref.angulos.forEach((a, i) => {{
    for (const m of ["erro_theta", "erro_pct", "pico_x_nl", "pico_x_lin", "pico_v_nl", "pico_v_lin"])
      if (!igual(a[m], r.mismatch.linhas[i][m])) tabelas++;
    if (a.caiu !== r.mismatch.linhas[i].caiu) tabelas++;
  }});
  if (ref.varredura.limite !== r.varredura.limite) limites++;
  ref.varredura.recupera.forEach((v, i) => {{ if (v !== r.varredura.recupera[i]) limites++; }});
}}
console.log(JSON.stringify({{ganhos, passos, serie, tabelas, limites, erros, campos: Object.keys(PARAMETROS)}}));
"""
        saida = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True,
                               timeout=600, check=True)
        r = json.loads(saida.stdout)
        self.assertLess(r["ganhos"], 1e-9)
        self.assertLessEqual(r["passos"], 1)
        self.assertLess(r["serie"], 1e-8)
        self.assertEqual((r["tabelas"], r["limites"], r["erros"]), (0, 0, 0))
        # Todas as entradas das células de parâmetros do notebook.
        self.assertEqual(r["campos"], ["M_carro", "m_haste", "l_cm", "g_grav", "I_haste", "b_atrito",
                                       "Q_xc", "Q_vxc", "Q_theta", "Q_vtheta", "R", "THETA0", "tf", "DT",
                                       "angulo_1", "angulo_2", "angulo_3", "angulo_4", "tf_angulos",
                                       "varredura_inicio", "varredura_fim", "varredura_passo", "tf_varredura"])

    def test_site_e_toolbox_usam_os_mesmos_arquivos(self):
        docs = RAIZ / "docs"
        if docs.is_dir():
            for nome in ARQUIVOS:
                self.assertEqual((SITE / nome).read_bytes(), (docs / nome).read_bytes(), msg=nome)
            pagina = (docs / "assuntos/lqr.html").read_text(encoding="utf-8")
            self.assertIn("data-laboratorio-lqr", pagina)
            self.assertIn('href="../lqr.css', pagina)
            self.assertIn('from "../lqr.js', pagina)
        sys.path.insert(0, str(RAIZ / "toolbox-controle"))
        try:
            from servidor import PAGINAS
        finally:
            sys.path.pop(0)
        for nome in ARQUIVOS:
            self.assertEqual(PAGINAS[f"/{nome}"][0], f"site/{nome}")
        self.assertIn('href="/lqr.css"', (SITE / "index.html").read_text(encoding="utf-8"))
        self.assertIn('tipo:"lqr"', (SITE / "ferramentas.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
