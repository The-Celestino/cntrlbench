"""Regressões da ingestão e da equivalência do subconjunto MATLAB suportado."""

import io
from pathlib import Path
import tempfile
import unittest
import zipfile

import numpy as np

from conversor import converter_inicializacao
from inventario import inspecionar
from projeto import montar_projeto, salvar_projeto


def zip_memoria(arquivos):
    dados = io.BytesIO()
    with zipfile.ZipFile(dados, "w") as zipado:
        for nome, conteudo in arquivos.items():
            zipado.writestr(nome, conteudo)
    return dados.getvalue()


def executar_fonte(texto):
    codigo, pendencias = converter_inicializacao(texto)
    if pendencias:
        raise AssertionError(pendencias)
    destino = {}
    exec(compile(codigo, "<conversão de ensaio>", "exec"), destino)
    return destino


class ConversorTest(unittest.TestCase):
    def test_lacos_e_indexacao_por_colunas(self):
        contexto = executar_fonte("""
            t = 0:.1:.5;
            for i = 1:length(t)
                x(:,i) = [t(i); i];
            end
            y = x(2,2:end-1);
            z = x(4);
            if z == 2
                esperado = 1;
            else
                esperado = -1;
            end
        """)
        np.testing.assert_allclose(contexto["x"], [[0, .1, .2, .3, .4, .5], [1, 2, 3, 4, 5, 6]])
        np.testing.assert_allclose(contexto["y"], [[2, 3, 4, 5]])
        self.assertEqual(contexto["esperado"], 1)

    def test_sfunc_saida_unica_e_multipla(self):
        contexto = executar_fonte("""
            function [sys,x0] = planta(t,x,u,flag)
            if flag == 0
                x0 = [2];
                sys = [1 0 1 1 0 0];
            elseif flag == 1
                sys = -2*x + u;
            else
                sys = [];
            end
            end
        """)
        planta = contexto["planta"]
        np.testing.assert_array_equal(planta(0, 2, 6, 1), 2)
        info, estado = planta(0, 0, 0, 0, _saidas=2)
        np.testing.assert_array_equal(info, [[1, 0, 1, 1, 0, 0]])
        np.testing.assert_array_equal(estado, [[2]])
        with self.assertRaisesRegex(ValueError, "x0"):
            planta(0, 2, 6, 1, _saidas=2)

    def test_ode45_preserva_forma_e_trajetoria(self):
        contexto = executar_fonte("""
            tspan = 0:0.1:1;
            [t,x] = ode45(@(t,x)-x,tspan,[1;2]);
        """)
        segundos = contexto["t"].ravel()
        np.testing.assert_allclose(contexto["x"], np.exp(-segundos[:, None]) * [[1, 2]],
                                   rtol=1e-3, atol=1e-6)

    def test_fsolve_e_jacobiana_simbolica(self):
        contexto = executar_fonte("""
            syms x y
            F = [x*x; x*y];
            estado = [x;y];
            [x,codigo] = fsolve(@(z)z*z-4,1);
            y = 5;
            J = double(subs(jacobian(F,estado)));
        """)
        np.testing.assert_allclose(contexto["J"], [[4, 0], [5, 2]], atol=1e-9)

    def test_diagnostico_da_dependencia_especializada(self):
        codigo, pendencias = converter_inicializacao("K = mpc(modelo,.1,10,2,W);")
        self.assertIsNone(codigo)
        self.assertEqual(pendencias[0]["linha"], 1)
        self.assertIn("adaptador de modelo", pendencias[0]["motivo"])

    def test_inventario_modelos_cache_e_caminho_invalido(self):
        mdl = b'Model {\n BlockType Sum\n FunctionName "planta"\n}'
        slx = zip_memoria({
            "simulink/blockdiagram.xml": '<ModelInformation><P Name="InitFcn">inicio</P></ModelInformation>',
            "simulink/systems/system_root.xml": '<System><Block BlockType="SubSystem"/></System>',
        })
        externo = zip_memoria({"modelo.slx": slx, "modelo.mdl.r2014a": mdl,
                               "simprj.zip": zip_memoria({"slprj/cache.m": b"x = 1;"}),
                               "../fora.m": b"x = 1;"})
        inventario = inspecionar("trabalho.zip", externo)
        por_tipo = [item for item in inventario if item["tipo"] == "Modelo Simulink"]
        self.assertEqual([item["detalhes"]["tipos_de_bloco"] for item in por_tipo],
                         [{"SubSystem": 1}, {"Sum": 1}])
        self.assertIn("Bloqueado", [item["estado"] for item in inventario])
        self.assertIn("Cache Simulink", [item["tipo"] for item in inventario])

    def test_inventario_orienta_correcao_e_preserva_os_itens_legiveis(self):
        entrada = zip_memoria({
            "principal.m": "x = 1;",
            "rascunho.m": "% Sem instruções",
            "ajuda.mlx": b"formato Live Script",
            "modelo.slx": "modelo ilegível",
            "interno.zip": "pacote ilegível",
            "vazio.zip": zip_memoria({}),
        })
        itens = {item["caminho"].split("!/")[-1]: item for item in inspecionar("projeto.zip", entrada)}
        self.assertEqual(itens["principal.m"]["estado"], "Identificado")
        self.assertEqual(itens["rascunho.m"]["estado"], "Vazio")
        self.assertIn(".m", itens["ajuda.mlx"]["proximo_passo"])
        self.assertIn("Simulink", itens["modelo.slx"]["proximo_passo"])
        self.assertIn("nova cópia", itens["interno.zip"]["proximo_passo"])
        self.assertIn("não contém arquivos", itens["vazio.zip"]["motivo"])
        self.assertTrue(all(item["proximo_passo"] for item in itens.values()
                            if item["estado"] in {"Bloqueado", "Parcial", "Vazio", "Cobertura pendente"}))

    def test_zip_de_projeto_com_auxiliar_gerado_e_requirements(self):
        entrada = zip_memoria({
            "auxiliar.m": "function d=auxiliar(t,x)\nd=-2*x;\nend",
            "main.m": "[t,y]=ode45(@(t,x)auxiliar(t,x),0:.1:1,1);",
        })
        relatorio, programas = montar_projeto("exemplo.zip", entrada)
        # Um arquivo só: a função auxiliar e o script principal, que roda no bloco final.
        self.assertEqual(list(programas), ["exemplo.py"])
        codigo = programas["exemplo.py"]
        self.assertIn("def auxiliar(", codigo)
        self.assertIn("def main():", codigo)
        self.assertTrue(codigo.rstrip().endswith("main()"))
        self.assertEqual({item["python"] for item in relatorio["conversao"]}, {"exemplo.py"})
        self.assertFalse(relatorio["resumo"]["equivalencia_matlab_validada"])
        with tempfile.TemporaryDirectory() as temp:
            p = Path(temp) / "saida.zip"
            salvar_projeto(p, relatorio, programas)
            with zipfile.ZipFile(p) as saida:
                self.assertIn("_operacoes_matlab.py", saida.namelist())
                self.assertIn("scipy", saida.read("requirements.txt").decode().splitlines())

    def test_funcao_utf16_e_dependencia_de_grafico(self):
        entrada = "function y=visualizar(x)\n% Série convertida\ny = x;\nplot(x,y);\nend".encode("utf-16")
        relatorio, programas = montar_projeto("visualizar.m", entrada)
        self.assertEqual(relatorio["inventario"][0]["tipo"], "Código MATLAB (função)")
        self.assertEqual(len(programas), 1)
        with tempfile.TemporaryDirectory() as temp:
            p = Path(temp) / "saida.zip"
            salvar_projeto(p, relatorio, programas)
            with zipfile.ZipFile(p) as saida:
                self.assertIn("matplotlib", saida.read("requirements.txt").decode().splitlines())

    def test_nome_de_modulo_cabe_no_windows(self):
        nome = "a" * 250 + ".m"
        _, programas = montar_projeto(nome, b"x = 1;")
        self.assertEqual(len(programas), 1)
        self.assertLess(len(next(iter(programas))), 255)

    def test_expoente_colchetes_texto_comentario_e_modulos(self):
        contexto = executar_fonte("""
            termo=-2^2; %% observação
            palavra = ['taxa ' '10%']; % comentário
            j = 1;
            mundo = [-1+j 2];
        """)
        self.assertEqual(contexto["termo"], -4)
        self.assertEqual(contexto["palavra"], "taxa 10%")
        np.testing.assert_array_equal(contexto["mundo"], [[0, 2]])


    def test_funcoes_de_mesmo_nome_em_pastas_diferentes_ficam_em_arquivos_separados(self):
        entrada = zip_memoria({
            "a/ganho.m": "function y=ganho(x)\ny=2*x;\nend", "a/usa.m": "z = ganho(1);",
            "b/ganho.m": "function y=ganho(x)\ny=3*x;\nend", "b/usa.m": "w = ganho(1);",
        })
        _, programas = montar_projeto("duas.zip", entrada)
        self.assertGreater(len(programas), 1)


class TesteCanalTfdata(unittest.TestCase):
    """tfdata(sys, 'v') num sistema com várias entradas e saídas."""

    def setUp(self):
        import control
        self.sistema = control.ss([[-2, 0], [1, -5]], [[1, 0], [0, 2]], [[1, 0], [0, 1]], [[0, 0], [0, 0]])

    def test_comentarios_viram_dicas_no_codigo_gerado(self):
        from projeto import _incluir_dicas, dicas_de_canal
        texto = "sys = ss(A,B,C,D);\n[num,den]=tfdata(sys,'v');\n% Kp=0.5\n% tau_p = 0.5\nk = 7;"
        self.assertEqual(dicas_de_canal(texto), {"ganho": 0.5, "tau": 0.5})
        codigo = _incluir_dicas("num, den = _matlab.tfdata(f(sys, 1), 'v', saidas=2)", {"ganho": 0.5})
        self.assertEqual(codigo, "num, den = _matlab.tfdata(f(sys, 1), 'v', saidas=2, dicas={'ganho': 0.5})")
        self.assertEqual(dicas_de_canal("% K=1\n% K=2\n"), {})

    def test_dicas_escolhem_um_unico_canal(self):
        from contextlib import redirect_stderr
        import _operacoes_matlab as matlab
        mensagens = io.StringIO()
        with redirect_stderr(mensagens):
            num, den = matlab.tfdata(self.sistema, "v", saidas=2, dicas={"ganho": 0.5, "tau": 0.5})
        # Canal saída 1 ← entrada 1: 1/(s + 2), mesmo que venha sem cancelar polos e zeros comuns.
        for s in (0.0, 1.0, 3.0j):
            self.assertAlmostEqual(np.polyval(num, s) / np.polyval(den, s), 1 / (s + 2))
        self.assertIn("saída 1 ← entrada 1 (K = 0.5, τ = 0.5), e ele foi usado", mensagens.getvalue())
        self.assertIn("sistema[0, 0]", mensagens.getvalue())

    def test_sem_escolha_unica_a_execucao_lista_os_canais(self):
        import _operacoes_matlab as matlab
        for dicas in (None, {"ganho": 9.0}):
            with self.subTest(dicas=dicas), self.assertRaisesRegex(ValueError, r"sistema\[1, 1\].*# saída 2 ← entrada 2: K = 0\.4"):
                matlab.tfdata(self.sistema, "v", saidas=2, dicas=dicas)
        num, den = matlab.tfdata(self.sistema, "v", saidas=2, canal=(2, 2))
        np.testing.assert_allclose(np.real(np.roots(den)), [-5.0, -2.0], atol=1e-9)
        with self.assertRaises(ValueError):
            matlab.tfdata(self.sistema, "v", saidas=2, canal=(3, 1))


if __name__ == "__main__":
    unittest.main()
