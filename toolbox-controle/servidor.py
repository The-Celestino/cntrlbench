"""Serve a interface e as ferramentas no endereço de loopback."""

import argparse
from base64 import b64encode
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import threading
from urllib.parse import unquote, urlsplit
import webbrowser

from inventario import LIMITE_ARQUIVO, inspecionar
from projeto import montar_projeto, salvar_projeto
import editor_local

RAIZ = Path(__file__).resolve().parent
PAGINAS = {
    "/": ("site/index.html", "text/html; charset=utf-8"),
    "/estilo.css": ("site/estilo.css", "text/css; charset=utf-8"),
    "/marca/raleway.woff2": ("site/marca/raleway.woff2", "font/woff2"),
    "/marca/cntrlbench.png": ("site/marca/cntrlbench.png", "image/png"),
    "/marca/cntrlbench-aba.png": ("site/marca/cntrlbench-aba.png", "image/png"),
    "/marca/politecnica.png": ("site/marca/politecnica.png", "image/png"),
    "/marca/ufba.png": ("site/marca/ufba.png", "image/png"),
    "/aplicacao.js": ("site/aplicacao.js", "text/javascript; charset=utf-8"),
    "/grafico.js": ("site/grafico.js", "text/javascript; charset=utf-8"),
    "/diagramas.js": ("site/diagramas.js", "text/javascript; charset=utf-8"),
    "/maker-matematica.js": ("site/maker-matematica.js", "text/javascript; charset=utf-8"),
    "/ferramentas.js": ("site/ferramentas.js", "text/javascript; charset=utf-8"),
    "/fundamentacao.js": ("site/fundamentacao.js", "text/javascript; charset=utf-8"),
    "/estudos-controle.js": ("site/estudos-controle.js", "text/javascript; charset=utf-8"),
    "/visuais.js": ("site/visuais.js", "text/javascript; charset=utf-8"),
    "/inferencial.js": ("site/inferencial.js", "text/javascript; charset=utf-8"),
    "/antecipacao.js": ("site/antecipacao.js", "text/javascript; charset=utf-8"),
    "/antecipacao-dados.js": ("site/antecipacao-dados.js", "text/javascript; charset=utf-8"),
    "/antecipacao.css": ("site/antecipacao.css", "text/css; charset=utf-8"),
    "/lqr.js": ("site/lqr.js", "text/javascript; charset=utf-8"),
    "/lqr-dados.js": ("site/lqr-dados.js", "text/javascript; charset=utf-8"),
    "/lqr.css": ("site/lqr.css", "text/css; charset=utf-8"),
    "/mpc.js": ("site/mpc.js", "text/javascript; charset=utf-8"),
    "/mpc-dados.js": ("site/mpc-dados.js", "text/javascript; charset=utf-8"),
    "/mpc.css": ("site/mpc.css", "text/css; charset=utf-8"),
    "/razao.js": ("site/razao.js", "text/javascript; charset=utf-8"),
    "/razao-dados.js": ("site/razao-dados.js", "text/javascript; charset=utf-8"),
    "/razao.css": ("site/razao.css", "text/css; charset=utf-8"),
    "/faixa-dividida.js": ("site/faixa-dividida.js", "text/javascript; charset=utf-8"),
    "/faixa-dividida-dados.js": ("site/faixa-dividida-dados.js", "text/javascript; charset=utf-8"),
    "/faixa-dividida.css": ("site/faixa-dividida.css", "text/css; charset=utf-8"),
    "/tempo-morto.js": ("site/tempo-morto.js", "text/javascript; charset=utf-8"),
    "/tempo-morto-dados.js": ("site/tempo-morto-dados.js", "text/javascript; charset=utf-8"),
    "/tempo-morto.css": ("site/tempo-morto.css", "text/css; charset=utf-8"),
    "/seletivo.js": ("site/seletivo.js", "text/javascript; charset=utf-8"),
    "/seletivo-dados.js": ("site/seletivo-dados.js", "text/javascript; charset=utf-8"),
    "/seletivo.css": ("site/seletivo.css", "text/css; charset=utf-8"),
    "/projeto-estados.js": ("site/projeto-estados.js", "text/javascript; charset=utf-8"),
    "/notebooks/mpc-csth.ipynb": ("notebooks/mpc-csth.ipynb", "application/x-ipynb+json"),
    "/notebooks/projeto-estados.ipynb": ("notebooks/projeto-estados.ipynb", "application/x-ipynb+json"),
    "/notebooks/otimizacao-estacionaria.ipynb": ("notebooks/otimizacao-estacionaria.ipynb", "application/x-ipynb+json"),
    "/laboratorio-comparativo.js": ("site/laboratorio-comparativo.js", "text/javascript; charset=utf-8"),
    "/adaptativo-piloto.js": ("site/adaptativo-piloto.js", "text/javascript; charset=utf-8"),
    "/notebooks/adaptativo.ipynb": ("notebooks/adaptativo.ipynb", "application/x-ipynb+json"),
    "/inferencial-flash.js": ("site/inferencial-flash.js", "text/javascript; charset=utf-8"),
    "/notebooks/inferencial.ipynb": ("notebooks/inferencial.ipynb", "application/x-ipynb+json"),
    "/restricoes.js": ("site/restricoes.js", "text/javascript; charset=utf-8"),
    "/notebooks/override.ipynb": ("notebooks/override.ipynb", "application/x-ipynb+json"),
    "/multivariavel.js": ("site/multivariavel.js", "text/javascript; charset=utf-8"),
    "/multivariavel-fig-a1-original.webp": ("site/multivariavel-fig-a1-original.webp", "image/webp"),
    "/notebooks/multivariavel.ipynb": ("notebooks/multivariavel.ipynb", "application/x-ipynb+json"),
    "/cascata.js": ("site/cascata.js", "text/javascript; charset=utf-8"),
    "/cascata-dados.js": ("site/cascata-dados.js", "text/javascript; charset=utf-8"),
    "/cascata.css": ("site/cascata.css", "text/css; charset=utf-8"),
    "/bancada.css": ("site/bancada.css", "text/css; charset=utf-8"),
    "/parametros.css": ("site/parametros.css", "text/css; charset=utf-8"),
    "/conversor.css": ("site/conversor.css", "text/css; charset=utf-8"),
    "/editor-python.js": ("site/editor-python.js", "text/javascript; charset=utf-8"),
    "/editor-python.css": ("site/editor-python.css", "text/css; charset=utf-8"),
    "/exemplos/rlc.html": ("piloto/relatorio_rlc.html", "text/html; charset=utf-8"),
    "/guia.txt": ("LEIA-ME.md", "text/plain; charset=utf-8"),
}
MODULOS = {"numpy", "scipy", "control", "plotly", "rarfile", "sympy"}
VAGAS = threading.BoundedSemaphore(2)
EDITOR = threading.BoundedSemaphore(1)
ROTAS_EDITOR = {"/api/editor/abrir", "/api/editor/executar"}


def nome_do_envio(cabecalho):
    nome = unquote(cabecalho).replace("\\", "/").rsplit("/", 1)[-1]
    if not nome or len(nome) > 255 or any(ord(caractere) < 32 for caractere in nome):
        raise ValueError("O arquivo precisa de um nome válido.")
    return nome


def simular(dados):
    if not isinstance(dados, dict) or not isinstance(dados.get("ferramenta"), str):
        raise ValueError("Selecione uma ferramenta de controle.")
    parametros = dados.get("parametros", {})
    if not isinstance(parametros, dict) or len(parametros) > 24:
        raise ValueError("Os parâmetros precisam estar em um objeto numérico.")
    if any(type(valor) not in {int, float} or abs(valor) > 1e12 or not math.isfinite(valor)
           for valor in parametros.values()):
        raise ValueError("Informe números finitos nos campos da simulação.")
    ferramenta = dados["ferramenta"]
    modo = dados.get("modo", "original")
    if modo == "comparacao":
        from mpc.comparacao import simular_comparacao

        return simular_comparacao(ferramenta, parametros)
    if modo != "original":
        raise ValueError("Escolha um modo de simulação conhecido.")
    if ferramenta == "mpc":
        from mpc.interface import simular_mpc

        return simular_mpc(parametros)
    if ferramenta == "lqr":
        from mpc.lqr_disciplina import simular_lqr_disciplina

        return simular_lqr_disciplina(parametros)
    if ferramenta == "adaptativo":
        from modelagem import simular_adaptativo

        return simular_adaptativo(parametros)
    if ferramenta == "tanque_conico":
        from modelagem import simular_tanque_conico

        return simular_tanque_conico(parametros)
    if ferramenta in {"reator_protec", "trocador_protec"}:
        from plantas_protec import simular as simular_protec

        return simular_protec(ferramenta, parametros)
    from controle import simular as simular_controle

    return simular_controle(ferramenta, parametros)


class Interface(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def host_permitido(self):
        porta = self.server.server_port
        return self.headers.get("Host", "") in {f"localhost:{porta}", f"127.0.0.1:{porta}"}

    def responder(self, status, tipo, corpo, download=None):
        self.send_response(status)
        self.send_header("Content-Type", tipo)
        if download:
            self.send_header("Content-Disposition", f'attachment; filename="{download}"')
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        self.wfile.write(corpo)

    def json(self, status, dados):
        corpo = json.dumps(dados, ensure_ascii=False, allow_nan=False).encode()
        self.responder(status, "application/json; charset=utf-8", corpo)

    def do_GET(self):
        if not self.host_permitido():
            self.json(403, {"erro": "Abra a Toolbox pelo endereço local exibido."})
            return
        rota = urlsplit(self.path).path
        if rota == "/api/estado":
            self.json(200, {"estado": "local"})
            return
        if rota not in PAGINAS:
            self.json(404, {"erro": "Página indisponível."})
            return
        arquivo, tipo = PAGINAS[rota]
        caminho = RAIZ / arquivo
        if caminho.is_file():
            nome_download = caminho.name if rota.startswith("/notebooks/") else None
            self.responder(200, tipo, caminho.read_bytes(), download=nome_download)
        else:
            self.json(404, {"erro": "O arquivo deste exemplo não está nesta instalação."})

    def do_POST(self):
        origem = self.headers.get("Origin")
        if not self.host_permitido() or (origem and origem != f'http://{self.headers["Host"]}'):
            self.json(403, {"erro": "A ferramenta aceita solicitações da interface local."})
            return
        rota = urlsplit(self.path).path
        if rota not in {"/api/inventario", "/api/conversor", "/api/simular"} | ROTAS_EDITOR:
            self.json(404, {"erro": "Ferramenta indisponível."})
            return
        if rota in ROTAS_EDITOR and (not origem or self.headers.get("X-CntrlBench-Editor") != "1"):
            self.json(403, {"erro": "Abra a bancada Python na interface local da Toolbox."})
            return
        limite = {"/api/simular": 65536, "/api/editor/executar": editor_local.LIMITE_JSON}.get(rota, LIMITE_ARQUIVO)
        try:
            comprimento = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            comprimento = 0
        if not 0 < comprimento <= limite:
            self.json(413, {"erro": f"O conteúdo deve ter entre 1 e {limite:,} bytes."})
            return
        vagas = EDITOR if rota == "/api/editor/executar" else VAGAS
        if not vagas.acquire(blocking=False):
            self.json(503, {"erro": "A ferramenta está ocupada. Tente de novo em instantes."})
            return
        try:
            self.connection.settimeout(25)
            corpo = self.rfile.read(comprimento)
            if len(corpo) != comprimento:
                raise ValueError("A leitura do arquivo foi interrompida.")
            if rota in {"/api/simular", "/api/editor/executar"}:
                if self.headers.get_content_type() != "application/json":
                    raise ValueError("A ferramenta espera dados JSON.")
                dados = json.loads(corpo)
                resultado = simular(dados) if rota == "/api/simular" else editor_local.executar(dados)
            else:
                if self.headers.get_content_type() != "application/octet-stream":
                    raise ValueError("Selecione um arquivo para processar.")
                nome = nome_do_envio(self.headers.get("X-Nome-Arquivo", ""))
                if rota == "/api/inventario":
                    resultado = {"inventario": inspecionar(nome, corpo)}
                elif rota == "/api/editor/abrir":
                    resultado = editor_local.abrir(nome, corpo)
                else:
                    resultado, programas = montar_projeto(nome, corpo)
                    with TemporaryDirectory(prefix="toolbox-") as pasta:
                        saida = Path(pasta) / "projeto-python.zip"
                        salvar_projeto(saida, resultado, programas)
                        resultado["pacote"] = b64encode(saida.read_bytes()).decode("ascii")
                    resultado["gerados"] = sum(1 for nome in programas if nome.endswith(".py"))
            self.json(200, resultado)
        except ModuleNotFoundError as erro:
            pacote = (erro.name or "").split(".")[0]
            if pacote in MODULOS:
                self.json(503, {"erro": f"Instale {pacote} com o inicializador da Toolbox."})
            else:
                self.json(503, {"erro": "O módulo desta ferramenta está ausente nesta instalação."})
        except (ValueError, TypeError, KeyError, OverflowError) as erro:
            self.json(422, {"erro": str(erro)[:500]})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (OSError, RuntimeError) as erro:
            self.log_error("%s: %s", type(erro).__name__, erro)
            self.json(500, {"erro": "A operação falhou no motor local. Veja os detalhes no terminal."})
        finally:
            vagas.release()


def principal():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--porta", type=int, default=8765)
    parser.add_argument("--sem-navegador", action="store_true")
    opcoes = parser.parse_args()
    if not 0 <= opcoes.porta <= 65535:
        parser.error("A porta deve estar entre 0 e 65535.")
    try:
        servidor = ThreadingHTTPServer(("127.0.0.1", opcoes.porta), Interface)
    except OSError as erro:
        parser.exit(2, f"Não foi possível abrir a porta local: {erro}\n")
    with servidor:
        url = f"http://127.0.0.1:{servidor.server_port}/"
        print(f"Toolbox aberta em {url}\nPressione Ctrl+C no terminal para encerrar.", flush=True)
        if not opcoes.sem_navegador:
            webbrowser.open(url)
        try:
            servidor.serve_forever()
        except KeyboardInterrupt:
            return 0


if __name__ == "__main__":
    sys.exit(principal())
