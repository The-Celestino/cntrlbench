"""Abre a Toolbox CntrlBench sem console.

Dê dois cliques neste arquivo. Na primeira execução ele prepara o ambiente
Python da pasta (.venv) e instala as dependências, mostrando o progresso numa
janela. Depois disso, abre direto o launcher.
"""

from __future__ import annotations

import hashlib
import os
from pathlib import Path
import queue
import re
import shutil
import subprocess
import sys
import threading
import time

RAIZ = Path(__file__).resolve().parent
LAUNCHER = RAIZ / "launcher" / "launcher.py"
REQUISITOS = (RAIZ / "requirements.txt", RAIZ / "launcher" / "requirements.txt")
VENV = RAIZ / ".venv"
NO_WINDOWS = os.name == "nt"
BIN = VENV / ("Scripts" if NO_WINDOWS else "bin")
PY = BIN / ("python.exe" if NO_WINDOWS else "python")
PYW = BIN / ("pythonw.exe" if NO_WINDOWS else "python")
MARCADOR = VENV / ".cntrlbench-launcher"
DADOS = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local" / "share") / "CntrlBench"
REGISTRO_INSTALACAO = DADOS / "instalacao.log"
REGISTRO_LAUNCHER = DADOS / "launcher.log"
SEM_JANELA = 0x08000000 if NO_WINDOWS else 0  # CREATE_NO_WINDOW
NOVO_CONSOLE = 0x00000010 if NO_WINDOWS else 0  # CREATE_NEW_CONSOLE
VERSAO_MINIMA = (3, 11)
MENSAGEM_FALHA_LAUNCHER = (
    "O launcher fechou ao abrir. O registro está abaixo. "
    "O modo clássico continua disponível e abre a Toolbox no navegador."
)

AZUL_NOITE = "#061a30"
AZUL = "#0b3667"
GELO = "#ecf1f5"
ACO = "#9db4ca"
FALHA = "#f08a80"


class FalhaPreparacao(Exception):
    """Erro com mensagem pronta para o usuário."""


def python_de_console() -> str:
    """Interpretador com console para subprocessos (pythonw não serve ao venv/pip)."""
    atual = Path(sys.executable)
    if atual.name.lower() == "pythonw.exe":
        irmao = atual.with_name("python.exe")
        if irmao.exists():
            return str(irmao)
    return str(atual)


def criador_de_venv() -> list[str]:
    """Prefere Python 3.12 ou 3.11 para criar o .venv, como o Abrir-Toolbox.cmd da Toolbox.

    Sem eles, usa o Python que abriu este arquivo (3.11 ou mais novo).
    """
    if NO_WINDOWS and shutil.which("py"):
        for versao in ("3.12", "3.11"):
            try:
                teste = subprocess.run(["py", f"-{versao}", "--version"], capture_output=True,
                                       creationflags=SEM_JANELA, timeout=20)
            except (OSError, subprocess.TimeoutExpired):
                continue
            if teste.returncode == 0:
                return ["py", f"-{versao}"]
    return [python_de_console()]


def assinatura() -> str:
    """Muda quando os requisitos mudam, para reinstalar só quando preciso."""
    resumo = hashlib.sha256()
    for arquivo in REQUISITOS:
        resumo.update(arquivo.name.encode())
        if arquivo.exists():
            resumo.update(arquivo.read_bytes())
    return resumo.hexdigest()


def precisa_preparar() -> bool:
    if not PY.exists() or not PYW.exists():
        return True
    try:
        return MARCADOR.read_text(encoding="utf-8").strip() != assinatura()
    except OSError:
        return True


def rodar(comando: list[str], avisar, registro) -> None:
    """Executa um comando sem console e repassa cada linha da saída."""
    processo = subprocess.Popen(
        comando,
        cwd=RAIZ,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        creationflags=SEM_JANELA,
        env={**os.environ, "PYTHONIOENCODING": "utf-8", "PIP_NO_INPUT": "1"},
    )
    assert processo.stdout is not None
    for bruta in processo.stdout:
        linha = bruta.decode("utf-8", "replace").rstrip()
        if linha:
            registro.write(linha + "\n")
            registro.flush()
            avisar("linha", linha)
    if processo.wait() != 0:
        raise FalhaPreparacao(
            "Um passo da instalação falhou. Confira a conexão com a internet e tente de novo. "
            "Se o erro continuar, apague a pasta .venv da Toolbox e abra este arquivo outra vez."
        )


def resumir_pip(linha: str) -> str | None:
    """Converte a saída do pip numa frase curta para a janela de progresso."""
    padroes = (
        (r"^Collecting (\S+)", "Baixando {}"),
        (r"^Downloading (\S+)", "Baixando {}"),
        (r"^Installing collected packages", "Instalando os pacotes no ambiente da Toolbox"),
        (r"^Successfully installed", "Pacotes instalados"),
        (r"^Requirement already satisfied: (\S+)", "Conferindo {}"),
    )
    for padrao, frase in padroes:
        achado = re.match(padrao, linha)
        if achado:
            nome = achado.group(1) if achado.groups() else ""
            nome = nome.rsplit("/", 1)[-1]
            if nome.endswith((".whl", ".tar.gz", ".zip")):
                nome = nome.split("-", 1)[0]
            nome = re.split(r"[<>=!~;\[]", nome)[0]
            return frase.format(nome)
    return None


def preparar(avisar) -> None:
    """Cria o .venv (se faltar) e instala os requisitos da Toolbox e do launcher."""
    if sys.version_info < VERSAO_MINIMA:
        versao = ".".join(map(str, sys.version_info[:3]))
        raise FalhaPreparacao(
            f"A Toolbox precisa do Python 3.11 ou mais novo. Este computador abriu o arquivo com o Python {versao}."
        )
    DADOS.mkdir(parents=True, exist_ok=True)
    with REGISTRO_INSTALACAO.open("w", encoding="utf-8") as registro:
        if not PY.exists():
            avisar("etapa", "Criando o ambiente Python da Toolbox")
            rodar([*criador_de_venv(), "-m", "venv", str(VENV)], avisar, registro)
        avisar("etapa", "Instalando as dependências (só na primeira vez)")
        comando = [str(PY), "-m", "pip", "install", "--disable-pip-version-check", "--progress-bar", "off"]
        for arquivo in REQUISITOS:
            comando += ["-r", str(arquivo)]
        rodar(comando, avisar, registro)
    MARCADOR.write_text(assinatura(), encoding="utf-8")
    # Mesmo marcador do Abrir-Toolbox.cmd: o modo clássico não reinstala o que já está pronto.
    (VENV / "cntrlbench-requirements.sha256").write_text(
        hashlib.sha256((RAIZ / "requirements.txt").read_bytes()).hexdigest(), encoding="ascii")


def abrir_launcher() -> subprocess.Popen:
    DADOS.mkdir(parents=True, exist_ok=True)
    try:
        if REGISTRO_LAUNCHER.stat().st_size > 1_000_000:
            REGISTRO_LAUNCHER.replace(REGISTRO_LAUNCHER.with_suffix(".log.antigo"))
    except OSError:
        pass
    registro = REGISTRO_LAUNCHER.open("a", encoding="utf-8")
    registro.write(f"\n=== {time.strftime('%Y-%m-%d %H:%M:%S')} launcher aberto por Abrir-Toolbox.pyw ===\n")
    registro.flush()
    inicio = registro.tell()
    processo = subprocess.Popen(
        [str(PYW), str(LAUNCHER)],
        cwd=RAIZ,
        stdin=subprocess.DEVNULL,
        stdout=registro,
        stderr=registro,
        creationflags=SEM_JANELA,
    )
    registro.close()
    processo.inicio_registro = inicio
    return processo


def conferir_inicio(processo: subprocess.Popen, espera: float = 6.0) -> str | None:
    """Devolve o registro do launcher se ele fechar com erro logo ao abrir."""
    try:
        codigo = processo.wait(timeout=espera)
    except subprocess.TimeoutExpired:
        return None
    if codigo == 0:
        return None
    try:
        with REGISTRO_LAUNCHER.open("r", encoding="utf-8", errors="replace") as arquivo:
            arquivo.seek(getattr(processo, "inicio_registro", 0))
            texto = arquivo.read()
        return texto[-6000:] or f"O launcher fechou com o código {codigo}."
    except OSError:
        return f"O launcher fechou com o código {codigo}."


def modo_classico() -> None:
    """Abre a Toolbox do jeito antigo: console + navegador."""
    subprocess.Popen(
        ["cmd.exe", "/c", str(RAIZ / "Abrir-Toolbox.cmd"), "/classico"],
        cwd=RAIZ,
        creationflags=NOVO_CONSOLE,
    )


def caixa_de_mensagem(titulo: str, texto: str) -> None:
    if NO_WINDOWS:
        import ctypes

        ctypes.windll.user32.MessageBoxW(None, texto, titulo, 0x10)
    else:
        print(f"{titulo}: {texto}", file=sys.stderr)


class JanelaPreparo:
    """Janela pequena em tkinter, usada só enquanto o ambiente é preparado."""

    def __init__(self, tk, ttk):
        self.tk = tk
        self.fila: queue.Queue = queue.Queue()
        self.raiz = tk.Tk()
        self.raiz.title("CntrlBench")
        self.raiz.configure(bg=AZUL_NOITE)
        self.raiz.resizable(False, False)
        largura, altura = 560, 330
        x = (self.raiz.winfo_screenwidth() - largura) // 2
        y = (self.raiz.winfo_screenheight() - altura) // 3
        self.raiz.geometry(f"{largura}x{altura}+{x}+{y}")
        icone = RAIZ / "launcher" / "cntrlbench.ico"
        if NO_WINDOWS and icone.exists():
            try:
                self.raiz.iconbitmap(default=str(icone))
            except tk.TclError:
                pass
        self.raiz.protocol("WM_DELETE_WINDOW", self.fechar)

        corpo = tk.Frame(self.raiz, bg=AZUL_NOITE, padx=28, pady=24)
        corpo.pack(fill="both", expand=True)
        topo = tk.Frame(corpo, bg=AZUL_NOITE)
        topo.pack(fill="x")
        emblema = RAIZ / "launcher" / "ui" / "marca" / "cntrlbench-claro.png"
        try:
            self.imagem = tk.PhotoImage(file=str(emblema)).subsample(4, 4)
            tk.Label(topo, image=self.imagem, bg=AZUL_NOITE).pack(side="left", padx=(0, 12))
        except tk.TclError:
            self.imagem = None
        tk.Label(topo, text="CntrlBench", fg=GELO, bg=AZUL_NOITE, font=("Segoe UI Semibold", 15)).pack(side="left")

        self.titulo = tk.Label(corpo, text="Preparando a Toolbox", fg=GELO, bg=AZUL_NOITE,
                               font=("Segoe UI Semibold", 13), anchor="w")
        self.titulo.pack(fill="x", pady=(22, 2))
        self.detalhe = tk.Label(corpo, text="Isso acontece só na primeira vez e leva alguns minutos.",
                                fg=ACO, bg=AZUL_NOITE, font=("Segoe UI", 10), anchor="w", justify="left",
                                wraplength=500)
        self.detalhe.pack(fill="x")

        estilo = ttk.Style(self.raiz)
        try:
            estilo.theme_use("clam")
        except tk.TclError:
            pass
        estilo.configure("Cntrl.Horizontal.TProgressbar", troughcolor="#0e2b4c", background=GELO,
                         bordercolor=AZUL_NOITE, lightcolor=GELO, darkcolor=GELO)
        self.barra = ttk.Progressbar(corpo, mode="indeterminate", style="Cntrl.Horizontal.TProgressbar")
        self.barra.pack(fill="x", pady=(16, 10))
        self.barra.start(12)

        self.log = tk.Text(corpo, height=5, bg="#03101f", fg=ACO, insertbackground=GELO, relief="flat",
                           font=("Consolas", 9), wrap="none", padx=8, pady=6)
        self.log.pack(fill="both", expand=True)
        self.log.configure(state="disabled")

        self.botoes = tk.Frame(corpo, bg=AZUL_NOITE)
        self.terminou = False
        self.raiz.after(80, self.consumir)

    def avisar(self, tipo: str, texto: str) -> None:
        self.fila.put((tipo, texto))

    def escrever_log(self, texto: str) -> None:
        self.log.configure(state="normal")
        self.log.insert("end", texto + "\n")
        self.log.see("end")
        self.log.configure(state="disabled")

    def consumir(self) -> None:
        try:
            while True:
                tipo, texto = self.fila.get_nowait()
                if tipo == "etapa":
                    self.titulo.configure(text=texto)
                elif tipo == "linha":
                    self.escrever_log(texto)
                    resumo = resumir_pip(texto)
                    if resumo:
                        self.detalhe.configure(text=resumo)
                elif tipo == "ocultar":
                    self.raiz.withdraw()
                elif tipo == "pronto":
                    self.terminou = True
                    self.raiz.destroy()
                    return
                elif tipo == "erro":
                    self.raiz.deiconify()
                    if isinstance(texto, tuple):
                        self.mostrar_erro(*texto)
                    else:
                        self.mostrar_erro(texto)
        except queue.Empty:
            pass
        self.raiz.after(80, self.consumir)

    def mostrar_erro(self, texto: str, registro: str | None = None) -> None:
        tk = self.tk
        self.barra.stop()
        self.barra.pack_forget()
        self.titulo.configure(text="Não foi possível abrir a Toolbox", fg=FALHA)
        self.detalhe.configure(text=texto)
        if registro:
            self.escrever_log(registro)
        for filho in self.botoes.winfo_children():
            filho.destroy()
        self.botoes.pack(fill="x", pady=(12, 0))

        def botao(texto_botao, acao, principal=False):
            tk.Button(self.botoes, text=texto_botao, command=acao, relief="flat", padx=14, pady=5,
                      bg=GELO if principal else "#0e2b4c", fg=AZUL if principal else GELO,
                      activebackground="#ffffff" if principal else "#173d66",
                      activeforeground=AZUL if principal else GELO, cursor="hand2",
                      font=("Segoe UI Semibold", 10)).pack(side="left", padx=(0, 8))

        botao("Tentar de novo", self.tentar_de_novo, principal=True)
        if NO_WINDOWS:
            botao("Abrir no modo clássico", self.classico)
            botao("Abrir pasta de registros", lambda: os.startfile(DADOS))
        botao("Fechar", self.fechar)

    def tentar_de_novo(self) -> None:
        subprocess.Popen([sys.executable, str(Path(__file__).resolve())], cwd=RAIZ, creationflags=SEM_JANELA)
        self.fechar()

    def classico(self) -> None:
        modo_classico()
        self.fechar()

    def fechar(self) -> None:
        self.terminou = True
        self.raiz.destroy()


def executar_com_janela() -> int:
    import tkinter as tk
    from tkinter import ttk

    janela = JanelaPreparo(tk, ttk)
    resultado = {"codigo": 0}

    def trabalho():
        try:
            if precisa_preparar():
                preparar(janela.avisar)
            janela.avisar("etapa", "Abrindo o launcher")
            processo = abrir_launcher()
            time.sleep(1.5)
            janela.avisar("ocultar", "")
            falha = conferir_inicio(processo)
            if falha:
                resultado["codigo"] = 1
                janela.avisar("erro", (MENSAGEM_FALHA_LAUNCHER, falha))
                return
            janela.avisar("pronto", "")
        except FalhaPreparacao as erro:
            resultado["codigo"] = 1
            janela.avisar("erro", str(erro))
        except Exception as erro:  # noqa: BLE001 - qualquer falha precisa chegar ao usuário
            resultado["codigo"] = 1
            janela.avisar("erro", f"{type(erro).__name__}: {erro}")

    threading.Thread(target=trabalho, daemon=True).start()
    janela.raiz.mainloop()
    return resultado["codigo"]


def executar_sem_janela() -> int:
    """Caminho rápido: ambiente pronto, abre o launcher sem mostrar nada antes."""
    processo = abrir_launcher()
    falha = conferir_inicio(processo)
    if not falha:
        return 0
    # Mostra o erro na mesma janela usada pelo preparo.
    try:
        import tkinter as tk
        from tkinter import ttk
    except ImportError:
        caixa_de_mensagem("CntrlBench", "O launcher fechou ao abrir. Veja " + str(REGISTRO_LAUNCHER))
        return 1
    janela = JanelaPreparo(tk, ttk)
    janela.mostrar_erro(MENSAGEM_FALHA_LAUNCHER, falha)
    janela.raiz.mainloop()
    return 1


def principal() -> int:
    faltando = [nome for nome in ("servidor.py", "requirements.txt", "site", "launcher") if not (RAIZ / nome).exists()]
    if faltando:
        caixa_de_mensagem(
            "CntrlBench",
            f"Faltam itens da Toolbox nesta pasta:\n{RAIZ}\n\nFaltando: {', '.join(faltando)}\n\n"
            "Extraia o ZIP completo e abra o Abrir-Toolbox.pyw de dentro da pasta toolbox-controle.",
        )
        return 1
    if not precisa_preparar():
        return executar_sem_janela()
    try:
        return executar_com_janela()
    except ImportError:
        # Python instalado sem tkinter: prepara em silêncio e avisa só se falhar.
        try:
            preparar(lambda *_: None)
        except FalhaPreparacao as erro:
            caixa_de_mensagem("CntrlBench", f"{erro}\n\nRegistro: {REGISTRO_INSTALACAO}")
            return 1
        return executar_sem_janela()


if __name__ == "__main__":
    sys.exit(principal())
