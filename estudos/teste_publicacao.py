"""Regressões de preservação editorial ao publicar notebooks e páginas."""
import copy
import json
from base64 import b64decode
import unittest
from gerar_paginas import (CELULAS_DAS_FIGURAS, DOCS, fonte_figura_de_ensaio,
                           acrescentar_referencias, acoes_notebook, base_nos_slides)

class PreservacaoEditorial(unittest.TestCase):
    def test_preserva_nota_termica_e_acrescenta_apenas_fonte_faltante(self):
        nota = '## Referências e origem do modelo\n\n22.570 kJ/kg é legado; a referência física é 2.257 kJ/kg.\n\n[Estudo](https://exemplo.test/estudo)\n'
        nb = {'cells': [{'cell_type': 'markdown', 'id': 'cntrlbench-referencias', 'metadata': {}, 'source': nota.splitlines(keepends=True)}]}
        fontes = [('Estudo', 'https://exemplo.test/estudo'), ('Fonte', 'https://exemplo.test/fonte')]
        acrescentar_referencias(nb, fontes)
        texto = ''.join(nb['cells'][0]['source'])
        self.assertIn(nota.strip(), texto)
        self.assertEqual(texto.count('https://exemplo.test/estudo'), 1)
        self.assertIn('https://exemplo.test/fonte', texto)
        anterior = copy.deepcopy(nb)
        acrescentar_referencias(nb, fontes)
        self.assertEqual(nb, anterior)

    def test_nao_duplica_referencias_ja_presentes_no_estudo(self):
        nb = {'cells': [{'cell_type': 'markdown', 'source': 'Fonte primária: https://exemplo.test/artigo'}]}
        anterior = copy.deepcopy(nb)
        acrescentar_referencias(nb, [('Artigo', 'https://exemplo.test/artigo')])
        self.assertEqual(nb, anterior)

    def test_distingue_estudo_integrado_e_preserva_link_download(self):
        html = acoes_notebook('mpc-integrado', '../')
        self.assertIn('download>Baixar estudo integrado', html)
        self.assertIn('Estudo integrado no Colab', html)
        self.assertIn('mpc-integrado.ipynb', html)

    def test_fundamentos_preservam_conteudo_tecnico(self):
        html = base_nos_slides({'slide': 'Fonte mantida no catálogo', 'blocos': [{'titulo': 'Observabilidade', 'texto': 'Verificar o posto.', 'equacao': 'posto(O) = n'}]})
        self.assertIn('Fundamentos complementares', html)
        self.assertIn('posto(O) = n', html)
        self.assertNotIn('Slides de aula', html)

    def test_figuras_integradas_correspondem_as_celulas_dos_estudos(self):
        casos = [
            ("inferencial", CELULAS_DAS_FIGURAS["inferencial"], "inferencial-cenarios.png"),
            ("adaptativo", CELULAS_DAS_FIGURAS["adaptativo"], "adaptativo-sensor.png"),
            ("multivariavel", CELULAS_DAS_FIGURAS["multivariavel"], "multivariavel-resposta-topo.png"),
            ("multivariavel", "ec986fd0", "multivariavel-regimes.png"),
            ("otimizacao-estacionaria", "432005c8", "otimizacao-mistura.png"),
            ("tempo-morto", CELULAS_DAS_FIGURAS["tempo-morto"], "smith-monografia.png"),
        ]
        for assunto, id_celula, nome in casos:
            with self.subTest(assunto=assunto, nome=nome):
                caderno = json.loads(fonte_figura_de_ensaio(assunto).read_text(encoding="utf-8"))
                celula = next(c for c in caderno["cells"] if c.get("id") == id_celula)
                png = next(o["data"]["image/png"] for o in celula["outputs"] if "image/png" in o.get("data", {}))
                self.assertEqual((DOCS / "assuntos/figuras" / nome).read_bytes(), b64decode("".join(png)))

if __name__ == '__main__':
    unittest.main()
