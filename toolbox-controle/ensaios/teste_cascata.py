"""Confere o laboratório de controle em cascata contra o notebook de origem."""

from pathlib import Path
import json
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/01_controle_cascata/toolbox.ipynb"
SITE = RAIZ / "toolbox-controle/site"
ARQUIVOS = ("cascata.js", "cascata-dados.js", "cascata.css")


def gerador():
    sys.path.insert(0, str(RAIZ / "estudos"))
    try:
        import gerar_cascata
    finally:
        sys.path.pop(0)
    return gerar_cascata


@unittest.skipUnless(NOTEBOOK.is_file(), "notebook de controle em cascata disponível só no repositório")
class TesteCascata(unittest.TestCase):
    def test_dados_da_pagina_seguem_o_notebook(self):
        modulo = gerador()
        gravados, novos = modulo.ler_dados_gravados(), modulo.montar_dados()
        # A identificação usa otimização numérica: mudanças de plataforma alteram os últimos dígitos.
        for canal, novo in novos["identificacao"].items():
            antigo = gravados["identificacao"][canal]
            self.assertEqual(antigo["escolhido"], novo["escolhido"])
            for nome, c in novo["candidatos"].items():
                self.assertAlmostEqual(antigo["candidatos"][nome]["K"], c["K"], delta=1e-3 * abs(c["K"]))
                self.assertAlmostEqual(antigo["candidatos"][nome]["fit_validacao"], c["fit_validacao"], delta=.1)
        self.assertEqual(gravados["base"], novos["base"])
        for antigo, novo in zip(gravados["referencias"], novos["referencias"]):
            self.assertEqual(antigo.get("erro"), novo.get("erro"))
            for nome, malha in novo.get("malhas", {}).items():
                self.assertEqual(antigo["malhas"][nome]["estavel"], malha["estavel"])
                self.assertAlmostEqual(antigo["malhas"][nome]["IAE"], malha["IAE"], delta=1e-2 * max(1, malha["IAE"]))
            if "verificacao" in novo:
                self.assertEqual(antigo["verificacao"]["falhas"], novo["verificacao"]["falhas"])

    def test_cascata_vence_na_perturbacao_entre_as_etapas(self):
        dados = gerador().ler_dados_gravados()
        d2 = next(r for r in dados["referencias"] if r["parametros"] == dados["exemplos"]["d2"]["parametros"])
        self.assertLess(d2["malhas"]["Cascata"]["IAE"], .2 * d2["malhas"]["Malha simples"]["IAE"])
        d1 = next(r for r in dados["referencias"] if r["parametros"] == dados["exemplos"]["d1"]["parametros"])
        self.assertAlmostEqual(d1["malhas"]["Cascata"]["IAE"], d1["malhas"]["Malha simples"]["IAE"], delta=1.)

    def test_teste_de_velocidade_acusa_a_inversao(self):
        dados = gerador().ler_dados_gravados()
        trocado = next(r for r in dados["referencias"] if r["parametros"] == dados["exemplos"]["trocado"]["parametros"])
        self.assertEqual(trocado["verificacao"]["falhas"], ["Malha fechada", "Processo (malha aberta)"])
        painel = dados["referencias"][0]
        self.assertEqual(painel["verificacao"]["falhas"], [])

    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{simular}} from {json.dumps((SITE / "cascata.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "cascata-dados.js").as_uri())};
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));
let projeto = 0, tempos = 0, iae = 0, serie = 0;
const problemas = [];
DADOS.referencias.forEach((ref, i) => {{
  const sim = simular(ref.parametros);
  if (ref.erro || sim.erro) {{ if (sim.erro !== ref.erro) problemas.push(`${{i}}: erro`); return; }}
  if (sim.projeto.avisos.length !== ref.avisos.length) problemas.push(`${{i}}: avisos`);
  for (const k of ["secundario", "primario", "simples"]) {{
    const a = sim.projeto[k], b = ref.projeto[k];
    for (const [x, y] of [[a.Kc, b.Kc], [a.lambda, b.lambda], [a.modelo.ganho, b.modelo[0]],
                          [a.modelo.constante, b.modelo[1]], [a.modelo.atraso, b.modelo[2]]]) projeto = Math.max(projeto, rel(x, y));
    for (const [x, y] of [[a.Ti, b.Ti], [a.Td, b.Td]])
      if ((x === null) !== (y === null)) problemas.push(`${{i}}: ${{k}} Ti/Td`); else if (x !== null) projeto = Math.max(projeto, rel(x, y));
  }}
  for (const [teste, par] of Object.entries(ref.verificacao.tempos))
    par.forEach((y, j) => {{
      const x = sim.verificacao.tempos[teste][j];
      if (y === null) {{ if (Number.isFinite(x)) problemas.push(`${{i}}: ${{teste}}`); }} else tempos = Math.max(tempos, rel(x, y));
    }});
  if (sim.verificacao.falhas.join() !== ref.verificacao.falhas.join()) problemas.push(`${{i}}: falhas`);
  for (const [nome, r] of Object.entries(ref.malhas)) {{
    const js = sim.malhas[nome];
    if (js.estavel !== r.estavel) problemas.push(`${{i}}: estabilidade`);
    iae = Math.max(iae, rel(js.metricas.IAE, r.IAE));
    const escala = Math.max(...["y1", "y2", "p"].flatMap(c => r[c].map(Math.abs)), 1e-9);
    for (const chave of ["y1", "y2", "p", "ysp2"]) if (r[chave])
      r[chave].forEach((v, k) => {{ serie = Math.max(serie, Math.abs(js[chave][k * DADOS.amostragem_referencia] - v) / escala); }});
  }}
}});
console.log(JSON.stringify({{projeto, tempos, iae, serie, problemas}}));
"""
        saida = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True,
                               timeout=300, check=True)
        diferencas = json.loads(saida.stdout)
        self.assertEqual(diferencas["problemas"], [])
        self.assertLess(diferencas["projeto"], 1e-9)
        self.assertLess(diferencas["tempos"], 1e-6)
        self.assertLess(diferencas["iae"], 1e-6)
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
        self.assertIn('href="/cascata.css"', (SITE / "index.html").read_text(encoding="utf-8"))
        self.assertIn('tipo:"cascata"', (SITE / "ferramentas.js").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
