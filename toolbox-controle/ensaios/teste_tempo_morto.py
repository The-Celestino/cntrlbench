"""Confere o laboratório de tempo morto e preditor de Smith contra o notebook de origem."""

from pathlib import Path
import json
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/06_tempo_morto_smith/toolbox.ipynb"
SITE = RAIZ / "toolbox-controle/site"
ARQUIVOS = ("tempo-morto.js", "tempo-morto-dados.js", "tempo-morto.css")


def gerador():
    sys.path.insert(0, str(RAIZ / "estudos"))
    try:
        import gerar_tempo_morto
    finally:
        sys.path.pop(0)
    return gerar_tempo_morto


@unittest.skipUnless(NOTEBOOK.is_file(), "notebook de tempo morto disponível só no repositório")
class TesteTempoMorto(unittest.TestCase):
    def test_dados_da_pagina_seguem_o_notebook(self):
        modulo = gerador()
        gravados, novos = modulo.ler_dados_gravados(), modulo.montar_dados()
        # A identificação usa otimização numérica: mudanças de plataforma alteram os últimos dígitos.
        for nome, novo in novos["identificacao"]["candidatos"].items():
            antigo = gravados["identificacao"]["candidatos"][nome]
            self.assertAlmostEqual(antigo["K"], novo["K"], delta=1e-6)
            self.assertAlmostEqual(antigo["theta"], novo["theta"], delta=.05)
            self.assertAlmostEqual(sum(antigo["constantes"]), sum(novo["constantes"]), delta=.05)
        self.assertEqual(gravados["ruido_normal"], novos["ruido_normal"])
        for antigo, novo in zip(gravados["referencias"], novos["referencias"]):
            for caso, r in novo["casos"].items():
                self.assertEqual(antigo["casos"][caso]["estavel"], r["estavel"], msg=caso)
                for chave, valor in r["metricas"].items():
                    if valor is None:
                        self.assertIsNone(antigo["casos"][caso]["metricas"][chave])
                    else:
                        self.assertAlmostEqual(antigo["casos"][caso]["metricas"][chave], valor,
                                               delta=1e-3 * max(1, abs(valor)), msg=f"{caso}: {chave}")

    def test_pid_b_da_monografia_so_e_estavel_com_o_preditor(self):
        dados = gerador().ler_dados_gravados()
        casos = dados["referencias"][1]["casos"]
        self.assertEqual(dados["referencias"][1]["parametros"]["controlador"], "PID B")
        self.assertFalse(casos["Sem preditor"]["estavel"])
        self.assertTrue(casos["Com preditor"]["estavel"])
        self.assertTrue(casos["Ideal"]["estavel"])
        # Com modelo exato, o preditor só desloca a resposta ideal: mesmo sobressinal.
        self.assertAlmostEqual(casos["Ideal"]["metricas"]["sobressinal"], casos["Com preditor"]["metricas"]["sobressinal"], places=6)
        # Atraso real de 45 s com o modelo identificado (≈ 25 s): o PID B perde a estabilidade.
        self.assertFalse(dados["referencias"][-1]["casos"]["Com preditor"]["estavel"])

    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{simular}} from {json.dumps((SITE / "tempo-morto.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "tempo-morto-dados.js").as_uri())};
const passo = DADOS.amostragem_referencia;
let metrica = 0, serie = 0, estabilidade = 0;
for (const ref of DADOS.referencias) {{
  const sim = simular(ref.parametros);
  for (const [caso, r] of Object.entries(ref.casos)) {{
    const js = sim.resultados[caso];
    if (js.estavel !== r.estavel) estabilidade++;
    metrica = Math.max(metrica, Math.abs(js.Kc - r.Kc) / r.Kc, Math.abs(js.Ti - r.Ti) / r.Ti);
    for (const [n, v] of Object.entries(r.metricas))
      if (v !== null) metrica = Math.max(metrica, Math.abs(js.metricas[n] - v) / Math.max(1, Math.abs(v)));
    r.y.forEach((v, i) => {{ serie = Math.max(serie, Math.abs(js.y[i * passo] - v)); }});
    r.u.forEach((v, i) => {{ serie = Math.max(serie, Math.abs(js.u[i * passo] - v) / Math.max(1, Math.abs(v))); }});
  }}
}}
console.log(JSON.stringify({{metrica, serie, estabilidade}}));
"""
        saida = subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True,
                               timeout=120, check=True)
        diferencas = json.loads(saida.stdout)
        self.assertEqual(diferencas["estabilidade"], 0)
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
        self.assertIn('href="/tempo-morto.css"', (SITE / "index.html").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
