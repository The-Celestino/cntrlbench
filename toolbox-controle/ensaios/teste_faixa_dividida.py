"""Confere a página do Exemplo 1 de controle por faixa dividida (split-range) contra o notebook de origem."""

from pathlib import Path
import json
import shutil
import subprocess
import sys
import unittest

RAIZ = Path(__file__).resolve().parents[2]
NOTEBOOK = RAIZ / "estrategias/04_split_range/toolbox.ipynb"
SITE = RAIZ / "toolbox-controle/site"


def gerador():
    sys.path.insert(0, str(RAIZ / "estudos"))
    try:
        import gerar_faixa_dividida
    finally:
        sys.path.pop(0)
    return gerar_faixa_dividida


@unittest.skipUnless(NOTEBOOK.is_file(), "notebook de faixa dividida disponível só no repositório")
class TesteFaixaDividida(unittest.TestCase):
    def test_dados_da_pagina_seguem_o_notebook(self):
        modulo = gerador()
        gravados, novos = modulo.ler_dados_gravados(), modulo.montar_dados()
        # A identificação usa otimização numérica: mudanças de plataforma alteram os últimos dígitos.
        tolerancia = {"IAE": 1e-2, "erro_final": 1e-3, "variacao_comando": 0.5, "trocas": 2}
        for recurso, modelo in novos["modelos"].items():
            for chave, valor in modelo.items():
                self.assertAlmostEqual(gravados["modelos"][recurso][chave], valor, delta=1e-4)
        for nome, novo in novos["exemplo_1"].items():
            antigo = gravados["exemplo_1"][nome]
            for chave, valor in novo["metricas"].items():
                if chave == "uso":
                    for recurso, uso in valor.items():
                        self.assertAlmostEqual(antigo["metricas"]["uso"][recurso], uso, delta=1e-2, msg=f"{nome}: uso {recurso}")
                else:
                    self.assertAlmostEqual(antigo["metricas"][chave], valor, delta=tolerancia[chave], msg=f"{nome}: {chave}")

    def test_so_a_faixa_dividida_alcanca_a_referencia_no_exemplo_1(self):
        exemplo = gerador().ler_dados_gravados()["exemplo_1"]
        so_agua = exemplo["Só água quente"]
        self.assertNotIn("eletrico", so_agua["faixas"])
        for nome in ("Divisão pelos ganhos", "Divisão pelos controladores"):
            self.assertLess(exemplo[nome]["metricas"]["IAE"], so_agua["metricas"]["IAE"] / 2)
            self.assertIn("eletrico", exemplo[nome]["faixas"])

    @unittest.skipUnless(shutil.which("node"), "Node.js não encontrado")
    def test_simulacao_da_pagina_reproduz_o_notebook(self):
        script = f"""
import {{simular}} from {json.dumps((SITE / "faixa-dividida.js").as_uri())};
import {{DADOS}} from {json.dumps((SITE / "faixa-dividida-dados.js").as_uri())};
const sim = simular();
let metrica = 0, serie = 0;
const passo = DADOS.amostragem_referencia;
for (const [nome, ref] of Object.entries(DADOS.exemplo_1)) {{
  const r = sim.resultados[nome];
  for (const [n, v] of Object.entries(ref.metricas)) {{
    if (n === "uso") for (const [k, u] of Object.entries(v)) metrica = Math.max(metrica, Math.abs(r.metricas.uso[k] - u));
    else metrica = Math.max(metrica, Math.abs(r.metricas[n] - v));
  }}
  ref.y.forEach((v, i) => {{ serie = Math.max(serie, Math.abs(r.y[i * passo] - v)); }});
  ref.v.forEach((v, i) => {{ serie = Math.max(serie, Math.abs(r.v[i * passo] - v)); }});
  for (const [k, u] of Object.entries(ref.u)) u.forEach((v, i) => {{ serie = Math.max(serie, Math.abs(r.u[k][i * passo] - v)); }});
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
