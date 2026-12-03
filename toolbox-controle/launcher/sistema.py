"""Integrações com o Windows: processos sem console, instância única e atalhos."""

from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys

NO_WINDOWS = os.name == "nt"
SEM_JANELA = 0x08000000 if NO_WINDOWS else 0  # CREATE_NO_WINDOW
APP_ID = "UFBA.CntrlBench.Toolbox"
TITULO_LAUNCHER = "CntrlBench"
NOME_ATALHO = "CntrlBench Toolbox.lnk"

_trabalho = None
_mutex = None


def definir_app_id() -> None:
    """Agrupa as janelas na barra de tarefas com o ícone do CntrlBench, e não o do Python."""
    if not NO_WINDOWS:
        return
    try:
        import ctypes

        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    except Exception:  # noqa: BLE001
        pass


def instancia_unica() -> bool:
    """True se esta é a única janela do launcher aberta."""
    global _mutex
    if not NO_WINDOWS:
        return True
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateMutexW.restype = wintypes.HANDLE
    kernel32.CreateMutexW.argtypes = (wintypes.LPVOID, wintypes.BOOL, wintypes.LPCWSTR)
    _mutex = kernel32.CreateMutexW(None, False, "Local\\CntrlBench.Launcher")
    return ctypes.get_last_error() != 183  # ERROR_ALREADY_EXISTS


def trazer_launcher_para_frente() -> None:
    """Usado quando o usuário abre o launcher de novo: mostra a janela que já existe."""
    if not NO_WINDOWS:
        return
    import ctypes

    user32 = ctypes.windll.user32
    janela = user32.FindWindowW(None, TITULO_LAUNCHER)
    if janela:
        user32.ShowWindow(janela, 9)  # SW_RESTORE
        user32.SetForegroundWindow(janela)


def anexar_ao_trabalho(processo: subprocess.Popen) -> None:
    """Liga o servidor ao launcher: se o launcher fechar (até por falha), o servidor fecha junto."""
    global _trabalho
    if not NO_WINDOWS:
        return
    try:
        import ctypes
        from ctypes import wintypes

        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.CreateJobObjectW.restype = wintypes.HANDLE
        kernel32.CreateJobObjectW.argtypes = (wintypes.LPVOID, wintypes.LPCWSTR)
        kernel32.SetInformationJobObject.argtypes = (wintypes.HANDLE, ctypes.c_int, wintypes.LPVOID,
                                                     wintypes.DWORD)
        kernel32.AssignProcessToJobObject.argtypes = (wintypes.HANDLE, wintypes.HANDLE)

        if _trabalho is None:
            class Basico(ctypes.Structure):
                _fields_ = [("PerProcessUserTimeLimit", ctypes.c_int64),
                            ("PerJobUserTimeLimit", ctypes.c_int64),
                            ("LimitFlags", wintypes.DWORD),
                            ("MinimumWorkingSetSize", ctypes.c_size_t),
                            ("MaximumWorkingSetSize", ctypes.c_size_t),
                            ("ActiveProcessLimit", wintypes.DWORD),
                            ("Affinity", ctypes.c_size_t),
                            ("PriorityClass", wintypes.DWORD),
                            ("SchedulingClass", wintypes.DWORD)]

            class ContadoresES(ctypes.Structure):
                _fields_ = [(nome, ctypes.c_uint64) for nome in (
                    "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
                    "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]

            class Estendido(ctypes.Structure):
                _fields_ = [("BasicLimitInformation", Basico),
                            ("IoInfo", ContadoresES),
                            ("ProcessMemoryLimit", ctypes.c_size_t),
                            ("JobMemoryLimit", ctypes.c_size_t),
                            ("PeakProcessMemoryUsed", ctypes.c_size_t),
                            ("PeakJobMemoryUsed", ctypes.c_size_t)]

            trabalho = kernel32.CreateJobObjectW(None, None)
            if not trabalho:
                return
            limites = Estendido()
            limites.BasicLimitInformation.LimitFlags = 0x2000  # KILL_ON_JOB_CLOSE
            if not kernel32.SetInformationJobObject(trabalho, 9, ctypes.byref(limites),
                                                    ctypes.sizeof(limites)):
                return
            _trabalho = trabalho
        kernel32.AssignProcessToJobObject(_trabalho, int(processo._handle))  # noqa: SLF001
    except Exception:  # noqa: BLE001 - sem o Job, o launcher ainda encerra o servidor ao fechar
        pass


def abrir_no_sistema(caminho: Path) -> None:
    if NO_WINDOWS:
        os.startfile(str(caminho))  # noqa: S606
    else:
        subprocess.Popen(["xdg-open", str(caminho)])


def mostrar_no_explorer(caminho: Path) -> None:
    if NO_WINDOWS:
        subprocess.Popen(["explorer.exe", "/select,", str(caminho)])
    else:
        abrir_no_sistema(caminho.parent)


def _python_sem_console_base() -> str:
    """pythonw da instalação base (não do .venv), para o atalho funcionar mesmo se o .venv for recriado."""
    candidatos = []
    base = getattr(sys, "_base_executable", None)
    if base:
        candidatos.append(Path(base).with_name("pythonw.exe"))
    candidatos.append(Path(sys.executable).with_name("pythonw.exe"))
    for candidato in candidatos:
        if candidato.exists():
            return str(candidato)
    return sys.executable


def criar_atalhos(raiz: Path, icone: Path) -> list[str]:
    """Cria atalhos na Área de Trabalho e no Menu Iniciar. Devolve os caminhos criados."""
    if not NO_WINDOWS:
        raise RuntimeError("Atalhos só podem ser criados no Windows.")
    script = (
        "$ErrorActionPreference='Stop';"
        "$shell=New-Object -ComObject WScript.Shell;"
        "$criados=@();"
        "foreach($pasta in @('Desktop','Programs')){"
        " $destino=Join-Path ([Environment]::GetFolderPath($pasta)) $env:CB_NOME;"
        " $s=$shell.CreateShortcut($destino);"
        " $s.TargetPath=$env:CB_ALVO; $s.Arguments=$env:CB_ARGS;"
        " $s.WorkingDirectory=$env:CB_DIR; $s.IconLocation=$env:CB_ICONE;"
        " $s.Description='Abre a Toolbox CntrlBench'; $s.Save(); $criados+=$destino };"
        "$criados -join [Environment]::NewLine"
    )
    ambiente = {
        **os.environ,
        "CB_NOME": NOME_ATALHO,
        "CB_ALVO": _python_sem_console_base(),
        "CB_ARGS": f'"{raiz / "Abrir-Toolbox.pyw"}"',
        "CB_DIR": str(raiz),
        "CB_ICONE": f"{icone},0",
    }
    resultado = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True, text=True, env=ambiente, creationflags=SEM_JANELA, timeout=40,
    )
    if resultado.returncode != 0:
        detalhe = (resultado.stderr or resultado.stdout).strip().splitlines()
        raise RuntimeError("O Windows não deixou criar os atalhos. " + (detalhe[-1] if detalhe else ""))
    return [linha for linha in resultado.stdout.splitlines() if linha.strip()]


def atalhos_existem() -> bool:
    if not NO_WINDOWS:
        return False
    perfil = Path(os.environ.get("USERPROFILE", Path.home()))
    appdata = Path(os.environ.get("APPDATA", perfil / "AppData" / "Roaming"))
    menu = appdata / "Microsoft" / "Windows" / "Start Menu" / "Programs" / NOME_ATALHO
    return menu.exists()


def mensagem_de_erro(titulo: str, texto: str, com_sim_nao: bool = False) -> bool:
    """Caixa de diálogo nativa para erros antes da janela principal existir."""
    if not NO_WINDOWS:
        print(f"{titulo}: {texto}", file=sys.stderr)
        return False
    import ctypes

    estilo = 0x10 | (0x04 if com_sim_nao else 0)  # MB_ICONERROR | MB_YESNO
    return ctypes.windll.user32.MessageBoxW(None, texto, titulo, estilo) == 6  # IDYES
