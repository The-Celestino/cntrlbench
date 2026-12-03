"""Controle do servidor local da Toolbox (servidor.py) sem console visível.

O servidor roda como subprocesso, exatamente como no Abrir-Toolbox.cmd antigo,
com --sem-navegador. A saída dele é capturada e mostrada no console do launcher.
"""

from __future__ import annotations

from collections import deque
import itertools
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import threading
import time
from urllib.request import ProxyHandler, Request, build_opener

from sistema import SEM_JANELA, anexar_ao_trabalho

RAIZ = Path(__file__).resolve().parent.parent
SERVIDOR = RAIZ / "servidor.py"
TEMPO_LIMITE_INICIO = 30.0
PORTAS_ALTERNATIVAS = 15

# urllib consulta o proxy do sistema; para o loopback, nunca.
_sem_proxy = build_opener(ProxyHandler({}))

REQUISICAO = re.compile(r'"(GET|POST|HEAD|PUT|DELETE|OPTIONS) [^"]*" \d{3}')


def python_de_console() -> str:
    atual = Path(sys.executable)
    if atual.name.lower() == "pythonw.exe":
        irmao = atual.with_name("python.exe")
        if irmao.exists():
            return str(irmao)
    return str(atual)


def toolbox_responde(porta: int, espera: float = 0.6) -> bool:
    """True quando a porta já serve uma Toolbox CntrlBench."""
    try:
        pedido = Request(f"http://127.0.0.1:{porta}/api/estado")
        with _sem_proxy.open(pedido, timeout=espera) as resposta:
            return json.loads(resposta.read(256)).get("estado") == "local"
    except Exception:  # noqa: BLE001 - qualquer falha significa "não é a Toolbox"
        return False


def porta_em_uso(porta: int) -> bool:
    """True se algum programa já escuta na porta (inclusive em 0.0.0.0) ou a reservou."""
    try:
        with socket.create_connection(("127.0.0.1", porta), timeout=0.3):
            return True
    except OSError:
        pass
    teste = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if os.name != "nt":
            # Conexões em TIME_WAIT de um servidor recém-encerrado não ocupam a porta.
            teste.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        teste.bind(("127.0.0.1", porta))
        return False
    except OSError:
        return True
    finally:
        teste.close()


class Motor:
    """Inicia, acompanha e encerra o servidor da Toolbox."""

    def __init__(self, ao_mudar=None):
        self._trava = threading.RLock()
        self._processo: subprocess.Popen | None = None
        self._contador = itertools.count(1)
        self._linhas: deque = deque(maxlen=3000)
        self._ao_mudar = ao_mudar or (lambda: None)
        self.estado = "parado"  # parado | iniciando | ativo | externo | erro
        self.porta: int | None = None
        self.mensagem = "Servidor parado"

    # ---------------------------------------------------------------- registro
    def registrar(self, texto: str, tipo: str = "info") -> None:
        self._linhas.append({"n": next(self._contador), "t": time.strftime("%H:%M:%S"),
                             "tipo": tipo, "texto": texto})

    def linhas_desde(self, n: int) -> list[dict]:
        return [linha for linha in list(self._linhas) if linha["n"] > n]

    def limpar(self) -> None:
        self._linhas.clear()

    # ------------------------------------------------------------------ estado
    @property
    def url(self) -> str | None:
        if self.estado in ("ativo", "externo") and self.porta:
            return f"http://127.0.0.1:{self.porta}/"
        return None

    def resumo(self) -> dict:
        return {"estado": self.estado, "porta": self.porta, "url": self.url, "mensagem": self.mensagem,
                "controlado": self._processo is not None}

    def _mudar(self, estado: str, mensagem: str) -> None:
        self.estado, self.mensagem = estado, mensagem
        try:
            self._ao_mudar()
        except Exception:  # noqa: BLE001
            pass

    # ------------------------------------------------------------------- ações
    def iniciar(self, porta_preferida: int = 8765) -> str:
        """Garante um servidor ativo e devolve a URL. Bloqueia até ficar pronto."""
        with self._trava:
            if self.estado in ("ativo", "externo") and self._vivo():
                return self.url  # type: ignore[return-value]
            if not SERVIDOR.exists():
                self._mudar("erro", "servidor.py não foi encontrado")
                raise RuntimeError(f"O servidor.py não está em {RAIZ}. Extraia o ZIP completo da Toolbox "
                                   "e mantenha a pasta launcher dentro de toolbox-controle.")

            porta = self._escolher_porta(porta_preferida)
            if self.estado == "externo":
                return self.url  # type: ignore[return-value]

            self._mudar("iniciando", f"Iniciando o servidor na porta {porta}")
            self.registrar(f"Iniciando o servidor local em http://127.0.0.1:{porta}/", "launcher")
            ambiente = {**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUNBUFFERED": "1"}
            self._processo = subprocess.Popen(
                [python_de_console(), "-u", str(SERVIDOR), "--porta", str(porta), "--sem-navegador"],
                cwd=RAIZ,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                creationflags=SEM_JANELA,
                env=ambiente,
            )
            anexar_ao_trabalho(self._processo)
            self.porta = porta
            processo = self._processo
            threading.Thread(target=self._ler_saida, args=(processo,), daemon=True).start()

            limite = time.monotonic() + TEMPO_LIMITE_INICIO
            while time.monotonic() < limite:
                if processo.poll() is not None:
                    codigo = processo.returncode
                    self._processo = None
                    self._mudar("erro", f"O servidor fechou ao iniciar (código {codigo})")
                    raise RuntimeError("O servidor fechou ao iniciar. Veja o console para os detalhes.")
                if toolbox_responde(porta):
                    self._mudar("ativo", f"Servidor ativo em 127.0.0.1:{porta}")
                    threading.Thread(target=self._vigiar, args=(processo,), daemon=True).start()
                    return self.url  # type: ignore[return-value]
                time.sleep(0.15)

            self.parar(silencioso=True)
            self._mudar("erro", "O servidor não respondeu a tempo")
            raise RuntimeError("O servidor não respondeu em 30 segundos. Veja o console para os detalhes.")

    def _escolher_porta(self, preferida: int) -> int:
        candidatas = [preferida] + [preferida + i for i in range(1, PORTAS_ALTERNATIVAS + 1)]
        for porta in candidatas:
            if not 1024 <= porta <= 65535:
                continue
            if not porta_em_uso(porta):
                if porta != preferida:
                    self.registrar(
                        f"A porta {preferida} está ocupada por outro programa. Usando a porta {porta}. "
                        "O Maker guarda o projeto por endereço, então nesta porta ele começa vazio.",
                        "aviso",
                    )
                return porta
            if toolbox_responde(porta):
                self.porta = porta
                self.registrar(
                    f"Já existe uma Toolbox aberta em http://127.0.0.1:{porta}/ (iniciada fora do launcher). "
                    "O launcher vai usá-la, mas não consegue mostrar o console nem encerrá-la.",
                    "aviso",
                )
                self._mudar("externo", f"Usando a Toolbox já aberta em 127.0.0.1:{porta}")
                return porta
        raise RuntimeError("Não encontrei uma porta livre entre "
                           f"{preferida} e {preferida + PORTAS_ALTERNATIVAS}.")

    def _vivo(self) -> bool:
        if self.estado == "externo":
            return bool(self.porta) and toolbox_responde(self.porta)
        return self._processo is not None and self._processo.poll() is None

    def _ler_saida(self, processo: subprocess.Popen) -> None:
        assert processo.stdout is not None
        for bruta in processo.stdout:
            texto = bruta.decode("utf-8", "replace").rstrip()
            if not texto or texto.startswith("Pressione Ctrl+C"):
                continue  # no launcher, quem encerra o servidor é o botão Parar ou fechar a janela
            if REQUISICAO.search(texto):
                tipo = "http"
            elif re.search(r"Traceback|Error|Erro|Exception|falhou", texto):
                tipo = "erro"
            else:
                tipo = "info"
            self.registrar(texto, tipo)

    def _vigiar(self, processo: subprocess.Popen) -> None:
        codigo = processo.wait()
        with self._trava:
            if self._processo is processo:
                self._processo = None
                self.registrar(f"O servidor foi encerrado (código {codigo}).", "erro")
                self._mudar("erro", "O servidor foi encerrado inesperadamente")

    def parar(self, silencioso: bool = False) -> None:
        with self._trava:
            processo, self._processo = self._processo, None
            if processo is not None and processo.poll() is None:
                processo.terminate()
                try:
                    processo.wait(timeout=4)
                except subprocess.TimeoutExpired:
                    processo.kill()
                if not silencioso:
                    self.registrar("Servidor encerrado pelo launcher.", "launcher")
            if self.estado == "externo" and not silencioso:
                self.registrar("A Toolbox externa continua aberta; feche-a pelo console onde foi iniciada.",
                               "aviso")
            self.porta = None
            self._mudar("parado", "Servidor parado")
