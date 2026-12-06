"""Diagramas Simulink simulados em Python e o material identificacao_sistemas de ponta a ponta."""

import io
import os
import re
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

import numpy as np

import _simulink as sl
from projeto import montar_projeto

sys.path.insert(0, str(Path(__file__).with_name("identificacao")))
import apoio  # noqa: E402


def mdl(blocos, ligacoes, extra=""):
    """Monta um MDL de texto mínimo: blocos = [(tipo, nome, {parâmetro: valor})]."""
    linhas = ["Model {", '  Name "teste"', '  StopTime "1"', extra, "  System {", '    Name "teste"']
    for tipo, nome, parametros in blocos:
        linhas += ["    Block {", f"      BlockType {tipo}", f'      Name "{nome}"']
        linhas += [f'      {chave} "{valor}"' for chave, valor in parametros.items()]
        linhas.append("    }")
    for origem, porta_o, destino, porta_d in ligacoes:
        linhas += ["    Line {", f'      SrcBlock "{origem}"', f"      SrcPort {porta_o}",
                   f'      DstBlock "{destino}"', f"      DstPort {porta_d}", "    }"]
    linhas += ["  }", "}"]
    return "\n".join(linhas).encode()


REGISTRO = {"SampleTime": "0.1", "MaxDataPoints": "inf", "SaveFormat": "Array"}


class Expressoes(unittest.TestCase):
    def test_subconjunto_matlab_dos_parametros(self):
        escopo = {"Fi_nom": 10.0, "Ts": 0.1, "_m_lambda": 2.0}
        casos = {"Fi_nom*0.8": 8.0, "Ts*4": 0.4, "pi*0.5^2": np.pi / 4, "-2^2": -4.0,
                 "lambda*3": 6.0, "1e3": 1000.0, "inf": np.inf}
        for texto, esperado in casos.items():
            with self.subTest(texto=texto):
                self.assertEqual(float(sl.avaliar(texto, escopo)), esperado)
        np.testing.assert_array_equal(sl.avaliar("[1 -2 3]"), [[1, -2, 3]])
        np.testing.assert_array_equal(sl.avaliar("[1 - 2]"), [[-1]])
        np.testing.assert_array_equal(sl.avaliar("[1 2; 3 4]"), [[1, 2], [3, 4]])
        with self.assertRaisesRegex(sl.ErroModelo, "não existe no workspace"):
            sl.avaliar("Fv_nom*2", escopo)


class Simulacao(unittest.TestCase):
    def test_sistema_externo_em_slx_e_mdl_opc(self):
        partes = {
            "simulink/blockdiagram.xml": '<ModelInformation><Model><System Ref="system_root"/></Model></ModelInformation>',
            "simulink/systems/system_root.xml": (
                '<System><Block BlockType="Constant" Name="Fonte" SID="1"/>'
                '<Block BlockType="ToWorkspace" Name="Registro" SID="2">'
                '<P Name="VariableName">y</P><P Name="SaveFormat">Array</P></Block>'
                '<Line><P Name="Src">1#out:1</P><P Name="Dst">2#in:1</P></Line></System>'
            ),
            "simulink/bddefaults.xml": (
                '<BlockDiagramDefaults><BlockParameterDefaults><Block BlockType="Constant">'
                '<P Name="Value">4</P></Block></BlockParameterDefaults></BlockDiagramDefaults>'
            ),
        }
        memoria = io.BytesIO()
        with ZipFile(memoria, "w") as arquivo:
            for nome, dados in partes.items():
                arquivo.writestr(nome, dados)
        texto = "__MWOPC_PACKAGE_BEGIN__ R2025b\n" + "".join(
            f"__MWOPC_PART_BEGIN__ /{nome}\n{dados}\n" for nome, dados in partes.items()
        ) + "__MWOPC_PACKAGE_END__\n"
        for nome, dados in [("modelo.slx", memoria.getvalue()), ("modelo.mdl", texto.encode())]:
            with self.subTest(nome=nome):
                modelo = sl.carregar(dados, nome)
                self.assertEqual(modelo.ligacoes, [("Fonte", 1, "Registro", 1)])
                self.assertEqual(modelo.blocos["Fonte"].p("Value"), "4")
                np.testing.assert_array_equal(sl.simular(modelo)["y"], 4)

    def test_sistema_vazio_nao_recebe_parecer_de_conversao(self):
        self.assertRegex(sl.verificar(sl.carregar(mdl([], [])))[0], "não tem blocos")

    def test_integrador_ganho_e_registro(self):
        modelo = sl.carregar(mdl(
            [("Constant", "C", {"Value": "a"}), ("Gain", "G", {"Gain": "3"}),
             ("Integrator", "I", {"InitialCondition": "1"}), ("ToWorkspace", "W", {"VariableName": "y", **REGISTRO})],
            [("C", 1, "G", 1), ("G", 1, "I", 1), ("I", 1, "W", 1)]))
        resultado = sl.simular(modelo, espaco={"a": 2.0})
        self.assertEqual(resultado["y"].shape, (11, 1))
        np.testing.assert_allclose(resultado["y"].ravel(), 1 + 6 * np.arange(11) * 0.1, atol=1e-8)

    def test_degrau_e_funcao_de_transferencia(self):
        modelo = sl.carregar(mdl(
            [("Step", "S", {"Time": "0.5", "Before": "0", "After": "1"}),
             ("TransferFcn", "T", {"Numerator": "[1]", "Denominator": "[tau 1]"}),
             ("ToWorkspace", "W", {"VariableName": "z", **REGISTRO, "SaveFormat": "StructureWithTime"})],
            [("S", 1, "T", 1), ("T", 1, "W", 1)]))
        resultado = sl.simular(modelo, espaco={"tau": 0.25})
        t = resultado["z"].Time.ravel()
        esperado = np.where(t >= 0.5, 1 - np.exp(-(t - 0.5) / 0.25), 0.0)
        np.testing.assert_allclose(resultado["z"].Data.ravel(), esperado, atol=2e-5)

    def test_ruido_respeita_semente_e_amostragem(self):
        modelo = sl.carregar(mdl(
            [("RandomNumber", "R1", {"Variance": "1e-2", "Seed": "7", "SampleTime": "0.2"}),
             ("RandomNumber", "R2", {"Variance": "1e-2", "Seed": "7", "SampleTime": "0.2"}),
             ("Sum", "D", {"Inputs": "+-"}),
             ("ToWorkspace", "W1", {"VariableName": "r", **REGISTRO}),
             ("ToWorkspace", "W2", {"VariableName": "d", **REGISTRO})],
            [("R1", 1, "W1", 1), ("R1", 1, "D", 1), ("R2", 1, "D", 2), ("D", 1, "W2", 1)]))
        resultado = sl.simular(modelo)
        r = resultado["r"].ravel()
        np.testing.assert_array_equal(resultado["d"], 0.0)       # mesma semente, mesma sequência
        np.testing.assert_array_equal(r[0:10:2], r[1:10:2])     # sorteio a cada 0,2 s, segurado no meio
        self.assertTrue(np.all(np.diff(r[0:10:2]) != 0))

    def test_bloco_sem_cobertura_e_explicado(self):
        modelo = sl.carregar(mdl([("Fcn", "F", {"Expr": "u^2"}), ("ToWorkspace", "W", {"VariableName": "y", **REGISTRO})],
                                 [("F", 1, "W", 1)]))
        self.assertTrue(any("Fcn" in problema for problema in sl.verificar(modelo)))
        with self.assertRaisesRegex(sl.ErroModelo, "Fcn"):
            sl.simular(modelo)


class ConversaoComDiagrama(unittest.TestCase):
    def test_projeto_tenta_diagramas_independentes_e_preserva_homonimos(self):
        memoria = io.BytesIO()
        with ZipFile(memoria, "w") as arquivo:
            for pasta, valor in [("a", "2"), ("b", "4")]:
                arquivo.writestr(f"{pasta}/planta.mdl", mdl(
                    [("Constant", "C", {"Value": valor}),
                     ("ToWorkspace", "W", {"VariableName": "y", **REGISTRO})],
                    [("C", 1, "W", 1)]))
            arquivo.writestr("invalido.mdl", b"sem diagrama")
            arquivo.writestr("sem_equivalente.mdl", mdl([("Fcn", "G", {})], []))
        relatorio, programas = montar_projeto("caso.zip", memoria.getvalue())
        self.assertEqual(relatorio["resumo"]["diagramas_simulados"], 2)
        self.assertEqual(relatorio["resumo"]["fontes_bloqueadas"], 2)
        self.assertEqual({n for n in programas if n.endswith(".mdl")}, {"planta.mdl", "planta_2.mdl"})
        codigo = programas["caso.py"]
        with tempfile.TemporaryDirectory() as pasta:
            for nome in ("planta.mdl", "planta_2.mdl"):
                Path(pasta, nome).write_bytes(programas[nome])
            escopo = {"__file__": str(Path(pasta, "caso.py")), "__name__": "caso"}
            exec(compile(codigo, "caso.py", "exec"), escopo)
            np.testing.assert_array_equal(escopo["simular_planta"]()["y"], 2)
            np.testing.assert_array_equal(escopo["simular_planta_2"]()["y"], 4)

    def test_diagrama_sem_cobertura_bloqueia_com_motivo(self):
        memoria = io.BytesIO()
        with ZipFile(memoria, "w") as arquivo:
            arquivo.writestr("caso/planta.mdl", mdl(
                [("Fcn", "F", {"Expr": "u^2"}), ("ToWorkspace", "W", {"VariableName": "y_med", **REGISTRO})],
                [("F", 1, "W", 1)]))
            arquivo.writestr("caso/analise.m", "m = mean(y_med);\nz = y_med(1:10);\n")
        relatorio, programas = montar_projeto("caso.zip", memoria.getvalue())
        linhas = {item["origem"].rsplit("/", 1)[-1]: item for item in relatorio["conversao"]}
        self.assertEqual(linhas["planta.mdl"]["estado"], "Bloqueado")
        self.assertIn("Fcn", linhas["planta.mdl"]["pendencias"][0]["motivo"])
        self.assertEqual(linhas["analise.m"]["estado"], "Bloqueado")
        self.assertEqual(programas, {})


class MaterialIdentificacao(unittest.TestCase):
    """O material da disciplina, do ZIP ao gráfico, só com Python."""

    @classmethod
    def setUpClass(cls):
        cls.pasta = tempfile.TemporaryDirectory()
        cls.destino = Path(cls.pasta.name)
        cls.relatorio = apoio.converter_material(cls.destino)

    @classmethod
    def tearDownClass(cls):
        cls.pasta.cleanup()

    def test_todas_as_fontes_sao_geradas(self):
        estados = {item["origem"].rsplit("/", 1)[-1]: item["estado"] for item in self.relatorio["conversao"]}
        self.assertEqual(set(estados), {"estimacao.m", "sim_simb.m", "tanque.m", "sim_tanque_teste.mdl"},
                         apoio.resumo_json(self.relatorio))
        self.assertTrue(all(estado.startswith("Gerado") for estado in estados.values()), estados)
        self.assertEqual(self.relatorio["resumo"]["diagramas_simulados"], 1)
        requisitos = (self.destino / "requirements.txt").read_text().split()
        self.assertTrue({"numpy", "scipy", "control", "sympy", "matplotlib"} <= set(requisitos))

    def test_ensaio_reproduz_o_diagrama(self):
        ensaio = apoio.ensaio_python(self.destino)
        self.assertEqual(ensaio.L_med.shape, (1001, 1))
        self.assertEqual(ensaio.Fi_med.shape, (1001, 1))
        # Fi alterna entre 0,8 e 1,2 de Fi_nom (desvio de ±2) a cada Ts*4 = 0,4 min.
        np.testing.assert_array_equal(np.unique(ensaio.Fi_med), [-2.0, 2.0])
        trocas = np.flatnonzero(np.diff(ensaio.Fi_med.ravel()))
        self.assertTrue(np.all((trocas + 1) % 4 == 0))
        # Ruído de medição com variância 1e-3 e o mesmo gerador (mesma semente) em L e T.
        self.assertAlmostEqual(float(ensaio.L_med[0, 0] - ensaio.T_med[0, 0]), 0.0, places=12)

    def test_estimacao_identifica_o_tanque(self):
        saida = apoio.rodar_script(self.destino, apoio.modulo_gerado(self.relatorio, "estimacao.m"))
        valores = apoio.parametros_impressos(saida)
        # Linearização do sim_simb.m: Kp = 0,4081 e tau = 0,3206 min (entrada ±20 %: pequena não linearidade).
        self.assertAlmostEqual(valores["Kp"], 0.408, delta=0.03)
        self.assertAlmostEqual(valores["Tp1"], 0.321, delta=0.03)
        self.assertGreater(valores["ajuste_validacao"], 85)

    def test_projeto_vira_um_arquivo_so_e_le_o_diagrama_da_pasta(self):
        arquivos = {item["python"] for item in self.relatorio["conversao"]}
        self.assertEqual(arquivos, {"identificacao_sistemas.py"})
        codigo = (self.destino / "identificacao_sistemas.py").read_text(encoding="utf-8")
        self.assertNotIn("base64", codigo)
        self.assertIn("with_name('sim_tanque_teste.mdl')", codigo)
        self.assertTrue((self.destino / "sim_tanque_teste.mdl").is_file())
        # Ordem do MATLAB: S-function, InitFcn, diagrama e o script principal.
        posicoes = [codigo.index(f"def {nome}(") for nome in ("tanque", "sim_simb", "simular_sim_tanque_teste", "estimacao")]
        self.assertEqual(posicoes, sorted(posicoes))

    def test_tfdata_traz_a_troca_exata_no_codigo_e_no_relatorio(self):
        codigo = (self.destino / "identificacao_sistemas.py").read_text(encoding="utf-8").splitlines()
        sim_simb = next(item for item in self.relatorio["conversao"] if item["origem"].endswith("sim_simb.m"))
        [acao] = sim_simb["acoes"]
        self.assertIn("_matlab.tfdata(sys, 'v'", codigo[acao["linha"] - 1])
        self.assertEqual(acao["codigo"], "num, den = _matlab.tfdata(sys[i, j], 'v', saidas=2)")
        self.assertIn("2 saídas (L, T) e 3 entradas (Fi, Ti, Fv)", acao["descricao"])
        self.assertIn("sim_simb.m, linha 43", acao["descricao"])
        comentario = "\n".join(codigo[acao["linha"] - 6:acao["linha"] - 1])
        self.assertIn("i = 0 (L), 1 (T); j = 0 (Fi), 1 (Ti), 2 (Fv)", comentario)

    def test_execucao_escolhe_o_canal_e_mostra_a_linha_pronta(self):
        resultado = subprocess.run([sys.executable, "identificacao_sistemas.py"], cwd=self.destino,
                                   capture_output=True, text=True, encoding="utf-8",
                                   env={**os.environ, "MPLBACKEND": "Agg", "PYTHONIOENCODING": "utf-8"}, timeout=300)
        self.assertEqual(resultado.returncode, 0, resultado.stderr)
        self.assertIn("L ← Fi (K = 0.4082, τ = 0.3206)", resultado.stderr)
        self.assertIn("num, den = _matlab.tfdata(sys[0, 0], 'v', saidas=2)  # L ← Fi", resultado.stderr)
        self.assertNotIn("Warning", resultado.stderr)

    def test_canal_fixado_no_codigo_dispensa_a_escolha_automatica(self):
        arquivo = self.destino / "identificacao_sistemas.py"
        original = arquivo.read_text(encoding="utf-8")
        try:
            fixado = re.sub(r"_matlab\.tfdata\(sys, 'v', saidas=2, [^\n]*\)$",
                            "_matlab.tfdata(sys[0, 0], 'v', saidas=2)", original, flags=re.M)
            self.assertNotEqual(fixado, original)
            arquivo.write_text(fixado, encoding="utf-8")
            resultado = subprocess.run([sys.executable, "-c", "import identificacao_sistemas as p; print(p.sim_simb()['num'])"],
                                       cwd=self.destino, capture_output=True, text=True, encoding="utf-8",
                                       env={**os.environ, "MPLBACKEND": "Agg", "PYTHONIOENCODING": "utf-8"}, timeout=300)
            self.assertEqual(resultado.returncode, 0, resultado.stderr)
            self.assertEqual(resultado.stderr, "")
        finally:
            arquivo.write_text(original, encoding="utf-8")

if __name__ == "__main__":
    unittest.main()
