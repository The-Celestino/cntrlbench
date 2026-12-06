"""Confere que a bancada lê, preserva e executa fontes no projeto temporário."""

from contextlib import contextmanager
from io import BytesIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from zipfile import ZipFile

import editor_local
from projeto import montar_projeto, salvar_projeto
from servidor import Interface, ThreadingHTTPServer


def zip_com(arquivos):
    memoria = BytesIO()
    with ZipFile(memoria, "w") as pacote:
        for nome, dados in arquivos.items():
            pacote.writestr(nome, dados)
    return memoria.getvalue()


def rodar(codigo):
    return editor_local.executar({"arquivos": {"ensaio.py": codigo},
                                  "principal": "ensaio.py", "confirmado": True})


class TesteEditorLocal(unittest.TestCase):
    def test_conversao_do_degrau_com_tempo_automatico_abre_e_executa(self):
        matlab = b"planta = tf([2], [3, 1]);\n[y, t] = step(planta);\nstep(planta);\nn = length(y);\ndisp(y(n));"
        relatorio, programas = montar_projeto("degrau.m", matlab)
        self.assertEqual(len(programas), 1, relatorio)
        with TemporaryDirectory() as temporario:
            caminho = Path(temporario) / "projeto.zip"
            salvar_projeto(caminho, relatorio, programas)
            fontes = editor_local.abrir("projeto.zip", caminho.read_bytes())
        resultado = editor_local.executar({
            "arquivos": fontes["arquivos"], "principal": next(iter(programas)), "confirmado": True,
        })
        self.assertEqual(resultado["codigo_saida"], 0, resultado["stderr"])
        self.assertAlmostEqual(float(resultado["stdout"].strip()), 2.0, delta=.01)
        self.assertEqual(len(resultado["figuras"]), 1)

    def test_zip_preserva_dependencias_e_executa_fonte_editada(self):
        inicial = editor_local.abrir("projeto.zip", zip_com({
            "modelo/principal.py": "from apoio import ganho\nprint(ganho)",
            "modelo/apoio.py": "ganho = 1",
            "LEIA-ME.txt": "Instruções.",
            "dados.csv": "x\n1",
        }))
        self.assertEqual(inicial["outros"], 0)
        self.assertEqual(set(inicial["dados"]), {"dados.csv"})
        arquivos = inicial["arquivos"]
        arquivos["modelo/apoio.py"] = "ganho = 42"
        resposta = editor_local.executar({"arquivos": arquivos, "principal": "modelo/principal.py", "confirmado": True})
        self.assertEqual((resposta["codigo_saida"], resposta["stdout"].strip()), (0, "42"))
        self.assertEqual(resposta["stderr"], "")

    def test_pacote_preserva_importacao_relativa(self):
        arquivos = {"modelo/__init__.py": "", "modelo/apoio.py": "ganho = 42",
                    "modelo/principal.py": "from .apoio import ganho\nprint(ganho)"}
        resposta = editor_local.executar({"arquivos": arquivos, "principal": "modelo/principal.py", "confirmado": True})
        self.assertEqual((resposta["codigo_saida"], resposta["stdout"].strip()), (0, "42"))

    def test_arquivo_legado_tem_codificacao_ajustada(self):
        original = "# coding: latin-1\nprint('vazão')"
        fonte = editor_local.abrir("legado.py", original.encode("latin-1"))["arquivos"]["legado.py"]
        self.assertIn("coding: utf-8", fonte)
        self.assertEqual(rodar(fonte)["stdout"].strip(), "vazão")

    def test_arquivos_com_caminhos_ou_nomes_invalidos_sao_recusados(self):
        for arquivos in ({"../ensaio.py": ""}, {"modelo/NUL.py": ""},
                         {"a.py": "", "a.py/ensaio.py": ""}, {"A.py": "", "a.py": ""}):
            with self.subTest(arquivos=arquivos), self.assertRaises(ValueError):
                editor_local.abrir("projeto.zip", zip_com(arquivos))

    def test_execucao_pede_confirmacao_e_informa_erro_do_python(self):
        with self.assertRaisesRegex(ValueError, "confia"):
            editor_local.executar({"arquivos": {"ensaio.py": "raise RuntimeError"}, "principal": "ensaio.py"})
        resposta = rodar("raise ValueError('falha controlada')")
        self.assertNotEqual(resposta["codigo_saida"], 0)
        self.assertIn("ValueError: falha controlada", resposta["stderr"])
        self.assertEqual(resposta["local"], {"arquivo": "ensaio.py", "linha": 1})

    def test_erro_na_dependencia_aponta_para_a_linha_da_fonte(self):
        arquivos = {"modelo/principal.py": "from apoio import ganho\nprint(ganho)",
                    "modelo/apoio.py": "# Valor inválido\nganho = 12 / 0"}
        resposta = editor_local.executar({"arquivos": arquivos, "principal": "modelo/principal.py", "confirmado": True})
        self.assertEqual(resposta["local"], {"arquivo": "modelo/apoio.py", "linha": 2})
        self.assertIn("ZeroDivisionError", resposta["stderr"])

    def test_tempo_e_saida_limitados(self):
        with patch.object(editor_local, "TEMPO_MAXIMO", 0.15):
            self.assertTrue(rodar("import time\ntime.sleep(60)")["expirou"])
        with patch.object(editor_local, "LIMITE_SAIDA", 128):
            resposta = rodar("print('a' * 500)")
        self.assertTrue(resposta["truncada"])
        self.assertEqual(len(resposta["stdout"]), 128)


@contextmanager
def servidor_local():
    with ThreadingHTTPServer(("127.0.0.1", 0), Interface) as servidor:
        tarefa = threading.Thread(target=servidor.serve_forever, daemon=True)
        tarefa.start()
        try:
            yield f"http://127.0.0.1:{servidor.server_port}"
        finally:
            servidor.shutdown()
            tarefa.join()


class TesteAPIEditor(unittest.TestCase):
    def test_requer_pagina_local_e_cabecalho_de_interface(self):
        with servidor_local() as url:
            corpo = json.dumps({"arquivos": {"ensaio.py": "print(123)"},
                                "principal": "ensaio.py", "confirmado": True}).encode()
            endpoint = url + "/api/editor/executar"
            for cab in ({"Origin": url}, {"Origin": "https://outro.exemplo", "X-CntrlBench-Editor": "1"}, {}):
                with self.subTest(cab=cab), self.assertRaises(HTTPError) as erro:
                    urlopen(Request(endpoint, corpo, {"Content-Type": "application/json", **cab}), timeout=5)
                self.assertEqual(erro.exception.code, 403)
            cab = {"Content-Type": "application/json", "Origin": url, "X-CntrlBench-Editor": "1"}
            with urlopen(Request(endpoint, corpo, cab), timeout=5) as resposta:
                self.assertEqual(json.load(resposta)["stdout"].strip(), "123")

    def test_arquivos_de_dados_vao_junto_na_execucao(self):
        inicial = editor_local.abrir("projeto.zip", zip_com({
            "leitura.py": "from pathlib import Path\nprint(Path(__file__).with_name('planta.mdl').read_text())",
            "planta.mdl": "Model { Name \"planta\" }",
            "relatorio.json": json.dumps({"conversao": [{"origem": "x.zip!/leitura.m", "python": "leitura.py",
                                                         "estado": "Gerado", "avisos": ["Confira o canal."],
                                                         "pendencias": [{"linha": 3, "motivo": "Sem equivalente."}]}]}),
        }))
        nota = inicial["notas"]["leitura.py"]
        self.assertEqual(nota["avisos"], ["leitura.m: Confira o canal."])
        self.assertEqual(nota["pendencias"], ["leitura.m, linha 3: Sem equivalente."])
        self.assertNotIn("relatorio.json", inicial["dados"])
        resposta = editor_local.executar({"arquivos": inicial["arquivos"], "dados": inicial["dados"],
                                          "principal": "leitura.py", "confirmado": True})
        self.assertEqual(resposta["stdout"].strip(), 'Model { Name "planta" }')

    def test_dados_com_nome_de_fonte_ou_corrompidos_sao_recusados(self):
        for dados in ({"ensaio.py": "eA=="}, {"planta.mdl": "nao-e-base64!"}, {"../planta.mdl": "eA=="}):
            with self.subTest(dados=dados), self.assertRaises(ValueError):
                editor_local.executar({"arquivos": {"ensaio.py": "print(1)"}, "dados": dados,
                                       "principal": "ensaio.py", "confirmado": True})

    def test_traceback_mostra_so_o_codigo_do_projeto(self):
        resposta = editor_local.executar({
            "arquivos": {"principal.py": "import _apoio\n_apoio.falhar()", "_apoio.py": "def falhar():\n    raise ValueError('canal')"},
            "principal": "principal.py", "confirmado": True})
        self.assertEqual(resposta["codigo_saida"], 1)
        self.assertIn('principal.py", line 2', resposta["stderr"])
        self.assertIn("ValueError: canal", resposta["stderr"])
        for camada in ("runpy", "<string>", "_apoio.py"):
            self.assertNotIn(camada, resposta["stderr"])


if __name__ == "__main__":
    unittest.main()
