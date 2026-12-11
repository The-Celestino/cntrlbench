"""Regressões de preservação editorial ao publicar notebooks e páginas."""
import copy
import unittest
from gerar_paginas import acrescentar_referencias, acoes_notebook, base_nos_slides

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

if __name__ == '__main__':
    unittest.main()
