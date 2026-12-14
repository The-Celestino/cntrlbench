"""Launcher da Toolbox CntrlBench.

Abre uma janela própria (pywebview + WebView2), inicia o servidor.py sem console
e mostra a Toolbox numa janela de aplicativo ou no navegador. Os arquivos da
Toolbox (servidor.py e a pasta site/) são usados como estão.
"""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path
import platform
import re
import socket
import sys
import threading
import webbrowser
from urllib.parse import urlsplit

PASTA = Path(__file__).resolve().parent
if str(PASTA) not in sys.path:
    sys.path.insert(0, str(PASTA))

import sistema  # noqa: E402
from motor import RAIZ, Motor  # noqa: E402

VERSAO = "1.0.0"
UI = PASTA / "ui" / "index.html"
ICONE = PASTA / "cntrlbench.ico"
DADOS = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local" / "share") / "CntrlBench"
ARMAZENAMENTO = DADOS / "webview"
ARQUIVO_AJUSTES = DADOS / "ajustes.json"
WEBVIEW2_DOWNLOAD = "https://developer.microsoft.com/microsoft-edge/webview2/"

PADRAO = {
    "abrir_em": "janela",          # janela | navegador
    "minimizar_launcher": True,
    "abrir_ao_iniciar": False,
    "porta": 8765,
    "atalhos_respondido": False,
}

FERRAMENTAS_RESERVA = [
    {"titulo": "Entrada de projeto", "itens": [
        {"id": "conversor", "nome": "Converter MATLAB"}, {"id": "inventario", "nome": "Inventariar projeto"},
        {"id": "maker", "nome": "Maker de diagramas"}, {"id": "guia", "nome": "Guia da disciplina"}]},
]

# Origens (esquema://host:porta) servidas pela Toolbox local. As janelas que
# carregam essas origens ganham menu de contexto, atalhos de teclado e o
# tratamento de links descrito em ajustar_janela_toolbox.
ORIGENS_TOOLBOX: set[str] = set()

log = logging.getLogger("cntrlbench")


def origem(url: str) -> str:
    partes = urlsplit(url)
    return f"{partes.scheme}://{partes.netloc}".lower()


def porta_livre() -> int:
    with socket.socket() as teste:
        teste.bind(("127.0.0.1", 0))
        return teste.getsockname()[1]


# ------------------------------------------------------------------- ajustes
def carregar_ajustes() -> dict:
    ajustes = dict(PADRAO)
    try:
        salvos = json.loads(ARQUIVO_AJUSTES.read_text(encoding="utf-8"))
        for chave, valor in salvos.items():
            if chave in PADRAO and type(valor) is type(PADRAO[chave]):
                ajustes[chave] = valor
    except (OSError, ValueError):
        pass
    if ajustes["abrir_em"] not in ("janela", "navegador"):
        ajustes["abrir_em"] = "janela"
    if not 1024 <= ajustes["porta"] <= 65535:
        ajustes["porta"] = PADRAO["porta"]
    return ajustes


def salvar_ajustes(ajustes: dict) -> None:
    DADOS.mkdir(parents=True, exist_ok=True)
    ARQUIVO_AJUSTES.write_text(json.dumps(ajustes, ensure_ascii=False, indent=2), encoding="utf-8")


def ler_ferramentas() -> list[dict]:
    """Lê os grupos e nomes de site/ferramentas.js, para os atalhos do launcher seguirem a Toolbox."""
    try:
        texto = (RAIZ / "site" / "ferramentas.js").read_text(encoding="utf-8")
        nomes = dict(re.findall(r'^\s*(\w+)\s*:\s*\{\s*nome\s*:\s*"([^"]+)"', texto, re.M))
        bloco = re.search(r"export\s+const\s+grupos\s*=\s*\[(.*?)\];", texto, re.S)
        grupos = []
        for titulo, ids in re.findall(r'\[\s*"([^"]+)"\s*,\s*\[([^\]]*)\]\s*\]', bloco.group(1) if bloco else ""):
            itens = [{"id": i, "nome": nomes[i]} for i in re.findall(r'"(\w+)"', ids) if i in nomes]
            if itens:
                grupos.append({"titulo": titulo, "itens": itens})
        return grupos or FERRAMENTAS_RESERVA
    except OSError:
        return FERRAMENTAS_RESERVA


# ------------------------------------------------------------- aplicativo
class Aplicativo:
    def __init__(self):
        self.ajustes = carregar_ajustes()
        self.motor = Motor()
        self.launcher = None
        self.janela_toolbox = None
        self.url_janela_toolbox: str | None = None
        self.paginas: list = []
        self.minimizadas: set[int] = set()
        self.encerrando = False
        self._trava = threading.RLock()

    # --- janelas ---------------------------------------------------------
    def _vigiar_minimizacao(self, janela) -> None:
        chave = id(janela)
        janela.events.minimized += lambda: self.minimizadas.add(chave)
        janela.events.restored += lambda: self.minimizadas.discard(chave)
        janela.events.maximized += lambda: self.minimizadas.discard(chave)

    def trazer_para_frente(self, janela) -> None:
        if janela is None:
            return
        if id(janela) in self.minimizadas:
            janela.restore()
        janela.show()

    def abrir_toolbox(self, destino: str | None = None, onde: str | None = None) -> dict:
        try:
            url = self.motor.iniciar(self.ajustes["porta"])
        except RuntimeError as erro:
            return {"ok": False, "erro": str(erro)}
        if destino and not re.fullmatch(r"[a-z0-9_]{1,40}", destino):
            destino = None
        alvo = url + (f"#{destino}" if destino else "")
        onde = onde or self.ajustes["abrir_em"]
        if onde == "navegador":
            webbrowser.open(alvo)
            self.motor.registrar(f"Toolbox aberta no navegador padrão: {alvo}", "launcher")
        else:
            self._abrir_janela(url, destino)
            if self.ajustes["minimizar_launcher"] and self.launcher is not None:
                self.launcher.minimize()
        return {"ok": True, "url": alvo}

    def _abrir_janela(self, url: str, destino: str | None) -> None:
        import webview

        alvo = url + (f"#{destino}" if destino else "")
        with self._trava:
            ORIGENS_TOOLBOX.add(origem(url))
            janela = self.janela_toolbox
            if janela is None:
                janela = webview.create_window(
                    "CntrlBench — Toolbox", alvo, width=1400, height=880, min_size=(960, 620),
                    maximized=True, background_color="#ffffff", text_select=True,
                    zoomable=True, draggable=True,  # Ctrl+roda do mouse e arrastar, como no navegador
                )
                self._vigiar_minimizacao(janela)
                janela.events.closed += lambda: self._toolbox_fechada(janela)
                self.janela_toolbox = janela
                self.url_janela_toolbox = url
                self.motor.registrar("Janela da Toolbox aberta.", "launcher")
                return
        if self.url_janela_toolbox != url:
            self.url_janela_toolbox = url
            janela.load_url(alvo)
        elif destino:
            janela.run_js(f"location.hash = {json.dumps(destino)};")
        self.trazer_para_frente(janela)

    def _toolbox_fechada(self, janela) -> None:
        with self._trava:
            if self.janela_toolbox is janela:
                self.janela_toolbox = None
                self.url_janela_toolbox = None
        self.minimizadas.discard(id(janela))
        if not self.encerrando:
            ativo = self.motor.estado in ("ativo", "externo")
            self.motor.registrar("Janela da Toolbox fechada." + (" O servidor continua ativo." if ativo else ""),
                                 "launcher")
            self.trazer_para_frente(self.launcher)

    def abrir_pagina(self, url: str) -> None:
        """Páginas extras do servidor (guia, relatório RLC) abrem numa janela própria."""
        import webview

        caminho = urlsplit(url).path
        nome = {"/guia.txt": "Guia de instalação e cobertura",
                "/exemplos/rlc.html": "Painel RLC"}.get(caminho, caminho.rsplit("/", 1)[-1])
        pagina = webview.create_window(f"CntrlBench — {nome}", url, width=1100, height=820,
                                       min_size=(640, 480), background_color="#ffffff", text_select=True,
                                       zoomable=True, draggable=True)
        self.paginas.append(pagina)
        pagina.events.closed += lambda: self.paginas.remove(pagina) if pagina in self.paginas else None

    def encerrar(self) -> None:
        if self.encerrando:
            return
        self.encerrando = True
        self.motor.parar(silencioso=True)
        for janela in [self.janela_toolbox, *self.paginas]:
            if janela is not None:
                try:
                    janela.destroy()
                except Exception:  # noqa: BLE001
                    pass

    # --- informações para a interface ------------------------------------
    def info(self) -> dict:
        return {
            "versao": VERSAO,
            "python": platform.python_version(),
            "pasta": str(RAIZ),
            "dados": str(DADOS),
            "ajustes": self.ajustes,
            "ferramentas": ler_ferramentas(),
            "atalhos_existem": sistema.atalhos_existem(),
            "windows": sistema.NO_WINDOWS,
            "notebook": (RAIZ / "Estudos-ENGF96.ipynb").exists(),
        }


class Api:
    """Funções chamadas pela interface do launcher (window.pywebview.api)."""

    def __init__(self, app: Aplicativo):
        self._app = app

    def info(self):
        return self._app.info()

    def estado(self, desde=0):
        app = self._app
        try:
            desde = int(desde)
        except (TypeError, ValueError):
            desde = 0
        return {
            "servidor": app.motor.resumo(),
            "linhas": app.motor.linhas_desde(desde),
            "toolbox_aberta": app.janela_toolbox is not None,
        }

    def iniciar(self, destino=None):
        return self._app.abrir_toolbox(destino)

    def abrir_navegador(self, destino=None):
        return self._app.abrir_toolbox(destino, onde="navegador")

    def parar(self):
        app = self._app
        app.motor.parar()
        if app.janela_toolbox is not None:
            app.janela_toolbox.destroy()
        return app.motor.resumo()

    def reiniciar(self):
        app = self._app
        app.motor.parar()
        try:
            url = app.motor.iniciar(app.ajustes["porta"])
        except RuntimeError as erro:
            return {"ok": False, "erro": str(erro)}
        janela = app.janela_toolbox
        if janela is not None and app.url_janela_toolbox != url:
            app.url_janela_toolbox = url
            janela.load_url(url)
        return {"ok": True, "url": url}

    def limpar_console(self):
        self._app.motor.limpar()
        return True

    def salvar_ajuste(self, chave, valor):
        app = self._app
        if chave not in PADRAO or type(valor) is not type(PADRAO[chave]):
            return {"ok": False, "erro": "Ajuste desconhecido."}
        if chave == "abrir_em" and valor not in ("janela", "navegador"):
            return {"ok": False, "erro": "Escolha janela ou navegador."}
        if chave == "porta" and not 1024 <= valor <= 65535:
            return {"ok": False, "erro": "Use uma porta entre 1024 e 65535."}
        app.ajustes[chave] = valor
        try:
            salvar_ajustes(app.ajustes)
        except OSError as erro:
            return {"ok": False, "erro": f"Não consegui salvar o ajuste: {erro.strerror}"}
        return {"ok": True, "ajustes": app.ajustes}

    def criar_atalhos(self):
        app = self._app
        try:
            criados = sistema.criar_atalhos(RAIZ, ICONE)
        except (RuntimeError, OSError) as erro:
            return {"ok": False, "erro": str(erro)}
        app.ajustes["atalhos_respondido"] = True
        salvar_ajustes(app.ajustes)
        app.motor.registrar("Atalhos criados: " + "; ".join(criados), "launcher")
        return {"ok": True, "criados": criados}

    def dispensar_atalhos(self):
        return self.salvar_ajuste("atalhos_respondido", True)

    def abrir_link(self, url):
        if isinstance(url, str) and url.startswith("https://"):
            webbrowser.open(url)
            return True
        return False

    def abrir_pasta(self, qual="toolbox"):
        caminho = {"toolbox": RAIZ, "dados": DADOS}.get(qual)
        if caminho is None:
            return False
        caminho.mkdir(parents=True, exist_ok=True)
        sistema.abrir_no_sistema(caminho)
        return True

    def mostrar_notebook(self):
        caminho = RAIZ / "Estudos-ENGF96.ipynb"
        if not caminho.exists():
            return False
        sistema.mostrar_no_explorer(caminho)
        return True

    def minimizar(self):
        if self._app.launcher is not None:
            self._app.launcher.minimize()

    def fechar(self):
        app = self._app
        app.encerrar()
        if app.launcher is not None:
            app.launcher.destroy()


# --------------------------------------------------------------- WebView2
def ajustar_janela_toolbox(edge, core) -> None:
    """Deixa a janela da Toolbox com o comportamento de uma aba de navegador.

    - menu do botão direito (copiar, colar, voltar, recarregar);
    - atalhos de teclado do navegador (Ctrl+F, F5, Alt+Seta, Ctrl+P);
    - links para outros sites abrem no navegador padrão;
    - páginas extras do servidor (guia, painel RLC) abrem numa janela própria,
      sem tirar a Toolbox da ferramenta em que você está.
    """
    janela = edge.pywebview_window
    url_inicial = janela.original_url or ""
    if origem(url_inicial) not in ORIGENS_TOOLBOX:
        return
    configuracao = core.Settings
    configuracao.AreDefaultContextMenusEnabled = True
    configuracao.AreBrowserAcceleratorKeysEnabled = True
    configuracao.IsStatusBarEnabled = True
    caminho_inicial = urlsplit(url_inicial).path or "/"

    def navegando(_remetente, argumentos):
        try:
            uri = str(argumentos.Uri)
            partes = urlsplit(uri)
            if partes.scheme not in ("http", "https"):
                return
            if origem(uri) in ORIGENS_TOOLBOX:
                if (partes.path or "/") == caminho_inicial:
                    return
                argumentos.Cancel = True
                threading.Thread(target=_aplicativo.abrir_pagina, args=(uri,), daemon=True).start()
            else:
                argumentos.Cancel = True
                webbrowser.open(uri)
        except Exception:  # noqa: BLE001
            log.exception("Falha ao tratar a navegação")

    core.NavigationStarting += navegando
    edge._cntrlbench_navegando = navegando  # noqa: SLF001 - mantém a referência viva


def preparar_webview2() -> bool:
    """Confere o WebView2 e instala o ajuste das janelas da Toolbox. False se faltar o WebView2."""
    from webview.platforms import winforms

    if not getattr(winforms, "is_chromium", False):
        return False
    try:
        edge = winforms.Chromium.EdgeChrome
        original = edge.on_webview_ready

        def pronto(self, remetente, argumentos):
            original(self, remetente, argumentos)
            try:
                if argumentos.IsSuccess:
                    ajustar_janela_toolbox(self, remetente.CoreWebView2)
            except Exception:  # noqa: BLE001 - sem o ajuste a Toolbox funciona, só sem menu de contexto
                log.exception("Não foi possível ajustar a janela da Toolbox")

        edge.on_webview_ready = pronto
    except Exception:  # noqa: BLE001
        log.exception("Ajuste do WebView2 indisponível nesta versão do pywebview")
    return True


_aplicativo: Aplicativo | None = None


def principal() -> int:
    global _aplicativo
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    sistema.definir_app_id()
    if not sistema.instancia_unica():
        sistema.trazer_launcher_para_frente()
        return 0

    try:
        import webview
    except ImportError:
        sistema.mensagem_de_erro("CntrlBench", "O pacote pywebview não está instalado no .venv da Toolbox. "
                                 "Apague a pasta .venv e abra o Abrir-Toolbox.pyw de novo.")
        print("pywebview ausente", file=sys.stderr)
        return 2

    if sistema.NO_WINDOWS and not preparar_webview2():
        print("WebView2 Runtime não encontrado", file=sys.stderr)
        if sistema.mensagem_de_erro(
            "CntrlBench",
            "Este computador não tem o Microsoft Edge WebView2 Runtime, que o launcher usa para desenhar "
            "a janela.\n\nQuer abrir a página de download agora? Depois de instalar, abra a Toolbox de novo.\n\n"
            "Enquanto isso, o modo clássico continua funcionando: Abrir-Toolbox.cmd /classico",
            com_sim_nao=True,
        ):
            webbrowser.open(WEBVIEW2_DOWNLOAD)
        return 3

    webview.settings["ALLOW_DOWNLOADS"] = True
    webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True
    ARMAZENAMENTO.mkdir(parents=True, exist_ok=True)

    app = _aplicativo = Aplicativo()
    app.launcher = webview.create_window(
        sistema.TITULO_LAUNCHER, str(UI), js_api=Api(app), width=1120, height=700,
        resizable=False, frameless=True, easy_drag=False, background_color="#061a30",
        text_select=False,
    )
    app._vigiar_minimizacao(app.launcher)  # noqa: SLF001
    app.launcher.events.closed += app.encerrar

    webview.start(
        private_mode=False,              # mantém o projeto do Maker entre sessões
        storage_path=str(ARMAZENAMENTO),
        http_port=porta_livre(),
        icon=str(ICONE),
        debug=os.environ.get("CNTRLBENCH_DEPURAR") == "1",
    )
    app.encerrar()
    return 0


if __name__ == "__main__":
    sys.exit(principal())
