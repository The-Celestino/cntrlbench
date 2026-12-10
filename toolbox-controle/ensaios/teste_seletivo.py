"""Confere o laboratório de controle seletivo contra o notebook de origem."""

from pathlib import Path
import json
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/05_controle_seletivo/toolbox.ipynb"
SITE = RAIZ / "toolbox-controle/site"
ARQUIVOS = ("seletivo.js", "seletivo-dados.js", "seletivo.css")


def gerador():
    sys.path.insert(0, str(RAIZ / "estudos"))
    try:
        import gerar_seletivo
    finally:
        sys.path.pop(0)
    return gerar_seletivo


@unittest.skipUnless(NOTEBOOK.is_file(), "notebook de controle seletivo disponível só no repositório")
class TesteSeletivo(unittest.TestCase):
    def test_dados_da_pagina_seguem_o_notebook(self):
        modulo = gerador()
        gravados, novos = modulo.ler_dados_gravados(), modulo.montar_dados()
        # A identificação usa otimização numérica: mudanças de plataforma alteram os últimos dígitos.
        for canal, novo in novos["identificacao"].items():
            antigo = gravados["identificacao"][canal]
            self.assertEqual(antigo["escolhido"], novo["escolhido"])
            for nome, c in novo["candidatos"].items():
                self.assertAlmostEqual(antigo["candidatos"][nome]["reduzido"][0], c["reduzido"][0], delta=1e-5)
                self.assertAlmostEqual(antigo["candidatos"][nome]["reduzido"][1], c["reduzido"][1], delta=.05)
        self.assertEqual(gravados["ruido_normal"], novos["ruido_normal"])
        self.assertEqual(gravados["publicados"], novos["publicados"])
        for antigo, novo in zip(gravados["referencias"], novos["referencias"]):
            for caso, r in novo["casos"].items():
                for chave, valor in r["metricas"].items():
                    if chave == "trocas":
                        # Perto do limiar, o ruído decide cada troca: só a ordem de grandeza é estável entre plataformas.
                        self.assertLessEqual(abs(antigo["casos"][caso]["metricas"][chave] - valor), max(2, .05 * valor))
                    else:
                        self.assertAlmostEqual(antigo["casos"][caso]["metricas"][chave], valor,
                                               delta=1e-2 * max(1, abs(valor)), msg=f"{caso}: {chave}")

    def test_seletor_protege_o_nivel_no_painel_do_notebook(self):
        casos = gerador().ler_dados_gravados()["referencias"][0]["casos"]
        so, seletor = casos["Só vazão"]["metricas"], casos["Seletor MAX"]["metricas"]
        self.assertLess(so["nivel_min"], 4.3)                  # só com vazão, o nível tende a ≈ 4,23 cm
        self.assertGreater(seletor["nivel_min"], 4.98)         # com MAX, para perto de 5 cm
        self.assertAlmostEqual(seletor["vazao_final"], 1.914, delta=.005)
        self.assertEqual(seletor["trocas"], 1)
        self.assertEqual(so["trocas"], 0)

    def test_sem_rastreamento_o_nivel_nao_assume(self):
        dados = gerador().ler_dados_gravados()
        caso = next(r for r in dados["referencias"] if r["parametros"]["Tt_nivel"] >= 1e5
                    and r["parametros"]["sintonia_nivel"] == "informado")
        self.assertEqual(caso["casos"]["Seletor MAX"]["metricas"]["tempo_nivel"], 0)

    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{simular}} from {json.dumps((SITE / "seletivo.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "seletivo-dados.js").as_uri())};
const passo = DADOS.amostragem_referencia, nomes = {{Kc: "proporcional", Ti: "integral", Tt: "rastreamento"}};
let metrica = 0, serie = 0, trocas = 0;
for (const ref of DADOS.referencias) {{
  const sim = simular(ref.parametros);
  for (const [canal, c] of Object.entries(ref.controladores))
    for (const [k, nome] of Object.entries(nomes)) metrica = Math.max(metrica, Math.abs(sim.controladores[canal][k] - c[nome]) / c[nome]);
  for (const [caso, r] of Object.entries(ref.casos)) {{
    const js = sim.resultados[caso];
    for (const [n, v] of Object.entries(r.metricas)) {{
      if (n === "trocas") {{ if (js.metricas.trocas !== v) trocas++; continue; }}
      metrica = Math.max(metrica, Math.abs(js.metricas[n] - v) / Math.max(1, Math.abs(v)));
    }}
    for (const chave of ["nivel", "vazao", "comando"])
      r[chave].forEach((v, i) => {{ serie = Math.max(serie, Math.abs(js[chave][i * passo] - v) / Math.max(1, Math.abs(v))); }});
    r.proposta_nivel.forEach((v, i) => {{ serie = Math.max(serie, Math.abs(js.propostaNivel[i * passo] - v) / Math.max(1, Math.abs(v))); }});
  }}
}}
console.log(JSON.stringify({{metrica, serie, trocas}}));
"""
        saida = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True,
                               timeout=120, check=True)
        diferencas = json.loads(saida.stdout)
        self.assertEqual(diferencas["trocas"], 0)
        self.assertLess(diferencas["metrica"], 1e-6)
        self.assertLess(diferencas["serie"], 1e-6)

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
        self.assertIn('href="/seletivo.css"', (SITE / "index.html").read_text(encoding="utf-8"))
        self.assertIn('tipo:"seletivo"', (SITE / "ferramentas.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
