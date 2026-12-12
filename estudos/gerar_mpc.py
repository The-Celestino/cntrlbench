"""Gera os dados do laboratório de MPC no tanque aquecido a partir do notebook.

O notebook ``docs/downloads/notebooks/mpc-visao-geral.ipynb`` é a fonte: este script executa as células
de parâmetros (seções 3.1, 4.1 e 7.1) e as funções do notebook (``montar_mpc``, ``montar_restricoes``,
``resolver_mpc_qp``, ``simular_mpc`` etc.) e grava ``toolbox-controle/site/mpc-dados.js``.

As simulações com a biblioteca control, que levam minutos, não são repetidas: o laboratório refaz o
cálculo "mão", que o próprio notebook confere com a biblioteca (seções 4.2 e 7.2). As maiores diferenças
entre os dois, gravadas nas saídas do notebook, vão para os dados do laboratório.

O laboratório em JavaScript (``mpc.js``) refaz as contas no navegador para qualquer combinação de
parâmetros. Os casos de referência gravados aqui são calculados pelas funções do próprio notebook e
servem para conferir o laboratório.

Uso: python estudos/gerar_mpc.py
"""

import ast
from contextlib import chdir, redirect_stdout
import html
from importlib.metadata import version
import io
import json
from pathlib import Path
import re
import tempfile
import warnings

import matplotlib

matplotlib.use("Agg")
import numpy as np  # noqa: E402
import scipy  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
NOTEBOOK = RAIZ / "docs/downloads/notebooks/mpc-visao-geral.ipynb"
SAIDA = RAIZ / "toolbox-controle/site/mpc-dados.js"
VERSOES = ("MPC", "IMPC", "MPC-FF")

# Valores das células de parâmetros do notebook, na ordem do laboratório: planta e ponto de operação
# (seção 3.1), pesos e horizontes (4.1), cenário de cenario_estudo() (4.2), planta simulada (6.2) e
# limites do QP (7.1). Limite None = sem limite, como no notebook.
PADRAO = {
    "rho": 1000.0, "Cp": 4.18, "raio": 0.5, "kv": 7.0, "lam": 2.257e4,
    "Fi_ss": 10.0, "Ti_ss": 40.0, "Fv_ss": 10.0, "TS": 0.1,
    "w_L": 100.0, "w_T": 100.0, "w_Fi": 1.0, "w_Fv": 1.0, "NP": 15, "NC": 2,
    "duracao": 100.0, "L0": 2.0408, "T0": 45.4, "t_L": 10.0, "r_L": 2.44896, "t_T": 50.0, "r_T": 59.02,
    "t_Ti": 80.0, "Ti_degrau": 48.0, "planta": "não linear",
    "restricoes": False,
    "u_min_Fi": 0.0, "u_max_Fi": 12.0, "u_min_Fv": 0.0, "u_max_Fv": 40.0,
    "du_min_Fi": -1.0, "du_max_Fi": 1.0, "du_min_Fv": -10.0, "du_max_Fv": 10.0,
    "y_min_L": None, "y_max_L": None, "y_min_T": None, "y_max_T": None,
}
# Combinações conferidas entre o notebook e o laboratório.
CASOS_REFERENCIA = {
    "Estudo de referência (padrão do notebook)": {},
    "Limites da seção 7.1 (QP)": {"restricoes": True},
    "Modelo linearizado como planta (seção 6.2)": {"planta": "linear"},
    "Limites da seção 7.1 com o modelo linearizado como planta (seção 7.3)": {"restricoes": True, "planta": "linear"},
    "Outra sintonia e limites nas saídas (QP inviável em parte das amostras)": {
        "w_L": 30.0, "w_T": 150.0, "w_Fi": 2.0, "w_Fv": 0.5, "NP": 25, "NC": 4, "restricoes": True,
        "u_max_Fv": 45.0, "du_min_Fv": -6.0, "du_max_Fv": 6.0, "y_min_L": 1.98, "y_max_T": 60.0},
    "Outra planta, outro período e outro cenário": {
        "rho": 990.0, "Cp": 4.0, "raio": 0.6, "kv": 6.0, "lam": 2.0e4, "Fi_ss": 9.0, "Ti_ss": 35.0,
        "Fv_ss": 12.0, "TS": 0.2, "w_T": 80.0, "w_Fv": 2.0, "NP": 10, "NC": 3, "duracao": 60.0,
        "L0": 2.2, "T0": 52.0, "t_L": 5.0, "r_L": 2.5, "t_T": 25.0, "r_T": 60.0, "t_Ti": 40.0,
        "Ti_degrau": 30.0, "restricoes": True, "u_max_Fi": 14.0, "u_max_Fv": 45.0},
}
SALTO = 10  # uma amostra a cada 10 nas séries gravadas para conferência

# Células do notebook usadas aqui, achadas pelo conteúdo (marca, nós a executar).
DEFINICOES = (ast.FunctionDef, ast.ClassDef, ast.Import, ast.ImportFrom)
CELULAS = (
    ("import control as ct", None),                       # importações
    ("def montar_mpc(", None),                            # seção 2: funções gerais do MPC
    ("rho = 1.0e3", None),                                # seção 3.1: parâmetros da planta
    ("def f_nl(", None),                                  # seção 3.2: planta não linear e estado estacionário
    ("A_sym = F_sym.jacobian", None),                     # seção 3.3: Jacobianas e discretização
    ("PESOS DE SINTONIA", None),                          # seção 4.1: pesos e horizontes
    ("def simular_mpc(", DEFINICOES + (ast.Assign,)),     # seção 4.2: sem os laços que simulam
    ("def iae(", (ast.FunctionDef,)),                     # seção 4.2: métricas
    ("LIMITES (mude aqui)", (ast.FunctionDef, ast.Assign)),  # seção 7.1: limites e restrições
)


def celulas_de_codigo():
    dados = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    return [celula for celula in dados["cells"] if celula["cell_type"] == "code"]


def fonte(celula):
    """Código da célula sem as linhas de instalação (%pip)."""
    return "\n".join(linha for linha in "".join(celula["source"]).splitlines()
                     if not linha.lstrip().startswith(("%", "!")))


def nomes_atribuidos(no):
    nomes = []
    for alvo in getattr(no, "targets", []):
        for parte in ast.walk(alvo):
            if isinstance(parte, ast.Name):
                nomes.append(parte.id)
    return nomes


def executar_celula(codigo, contexto, manter=None, fixos=None):
    """Executa a célula nó a nó. As expressões soltas (display, print) não importam aqui; `manter` restringe
    os nós executados; as variáveis de `fixos` recebem o valor do caso logo depois de atribuídas."""
    for no in ast.parse(codigo).body:
        if isinstance(no, ast.Expr) or (manter and not isinstance(no, manter)):
            continue
        exec(compile(ast.Module(body=[no], type_ignores=[]), str(NOTEBOOK), "exec"), contexto)
        for nome in nomes_atribuidos(no):
            if fixos and nome in fixos:
                contexto[nome] = fixos[nome]


def limites(p):
    """LIMITES da seção 7.1 com os valores do laboratório (campo vazio = sem limite naquele sinal)."""
    def vetor(a, b, infinito):
        if p[a] is None and p[b] is None:
            return None
        return [infinito if p[a] is None else float(p[a]), infinito if p[b] is None else float(p[b])]
    return dict(u_min=vetor("u_min_Fi", "u_min_Fv", -np.inf), u_max=vetor("u_max_Fi", "u_max_Fv", np.inf),
                du_min=vetor("du_min_Fi", "du_min_Fv", -np.inf), du_max=vetor("du_max_Fi", "du_max_Fv", np.inf),
                y_min=vetor("y_min_L", "y_min_T", -np.inf), y_max=vetor("y_max_L", "y_max_T", np.inf))


def executar_notebook(p):
    """Contexto do notebook com os parâmetros do caso no lugar dos valores das células de parâmetros."""
    fixos = {"rho": p["rho"], "Cp": p["Cp"], "At": np.pi*p["raio"]**2, "kv": p["kv"], "lam": p["lam"],
             "Fi_ss": p["Fi_ss"], "Ti_ss": p["Ti_ss"], "Fv_ss": p["Fv_ss"], "TS": p["TS"],
             "Q": np.diag([p["w_L"]**2, p["w_T"]**2]), "R": np.diag([p["w_Fi"]**2, p["w_Fv"]**2]),
             "NP": int(p["NP"]), "NC": int(p["NC"]), "LIMITES": limites(p)}
    celulas = [fonte(c) for c in celulas_de_codigo()]
    contexto = {"__name__": "mpc_notebook"}
    with tempfile.TemporaryDirectory() as pasta, chdir(pasta), redirect_stdout(io.StringIO()), \
            warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for marca, manter in CELULAS:
            achadas = [codigo for codigo in celulas if marca in codigo]
            if len(achadas) != 1:
                raise RuntimeError(f"A marca {marca!r} deveria aparecer em uma célula do notebook ({len(achadas)}).")
            executar_celula(achadas[0], contexto, manter, fixos)
    return contexto


def cenario(nb, p):
    """O cenário de cenario_estudo() com os instantes e os valores do laboratório."""
    TS = nb["TS"]
    t = np.arange(int(round(p["duracao"]/TS)) + 1)*TS
    r = np.column_stack([np.where(t >= p["t_L"] - 1e-9, p["r_L"], p["L0"]),
                         np.where(t >= p["t_T"] - 1e-9, p["r_T"], p["T0"])])
    d = np.where(t >= p["t_Ti"] - 1e-9, p["Ti_degrau"], p["Ti_ss"])
    return dict(t=t, r=r, d=d, x0=np.array([p["L0"], p["T0"]], dtype=float))


def numero(v, casas=12):
    v = float(v)
    if np.isnan(v):
        return None
    if np.isinf(v):
        return "inf" if v > 0 else "-inf"
    return round(v, casas)


def lista(valores, casas=12):
    return [numero(v, casas) for v in np.ravel(valores)]


def metricas(nb, res, p):
    """A tabela de desempenho da seção 4.2 (iae e erro_em do notebook), com os instantes do cenário do caso."""
    iae, erro_em, TS = nb["iae"], nb["erro_em"], nb["TS"]
    fim = p["duracao"] + TS/10                     # o notebook usa 100,01 min para incluir a última amostra
    k_ti = int(round(p["t_Ti"]/TS))
    apos = np.abs(res["r"][k_ti:, 1] - res["X"][k_ti:, 1])
    U = res["U"]
    dU = np.abs(np.diff(np.vstack([nb["u_ss"][[0, 2]], U]), axis=0))
    return {
        "erro_L_antes_T": numero(erro_em(res, 0, p["t_T"] - TS)),
        "erro_T_antes_Ti": numero(erro_em(res, 1, p["t_Ti"] - TS)),
        "pico_T_apos_Ti": numero(apos.max()) if len(apos) else None,
        "iae_T_apos_Ti": numero(iae(res, 1, p["t_Ti"], fim)),
        "erro_T_fim": numero(erro_em(res, 1, p["duracao"])),
        "iae_T": numero(iae(res, 1, 0, fim)),
        "iae_L": numero(iae(res, 0, 0, fim)),
        "Fi_min": numero(U[:, 0].min()), "Fi_max": numero(U[:, 0].max()),
        "Fv_min": numero(U[:, 1].min()), "Fv_max": numero(U[:, 1].max()),
        "dFi_max": numero(dU[:, 0].max()), "dFv_max": numero(dU[:, 1].max()),
        "amostras_ativas": int((res["ativas"] > 0).sum()), "amostras_inviaveis": int(res["inviavel"].sum()),
    }


def calcular_caso(ajustes):
    """Repete, para um conjunto de parâmetros, as contas das seções 3, 4, 6.2 e 7 do notebook."""
    p = {**PADRAO, **ajustes}
    nb = executar_notebook(p)
    cen = cenario(nb, p)
    caso = {"parametros": p, "xs": lista(nb["xs"]), "A": lista(nb["A"]), "B": lista(nb["B"]),
            "Ad": lista(nb["Ad"]), "Bd": lista(nb["Bd_todas"]), "polos_malha_aberta": lista(np.sort(np.linalg.eigvals(nb["A"]).real))}
    versoes = {}
    for v in VERSOES:
        ctrl = nb["CTRL"][v]
        K = nb["ganho_primeiro_movimento"](ctrl)
        restr = nb["RESTR"][v] if p["restricoes"] else None
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            res = nb["simular_mpc"](v, cen, metodo="mão", planta=p["planta"], restr=restr)
        if not (np.isfinite(res["X"]).all() and np.isfinite(res["U"]).all()):
            raise RuntimeError(f"O caso {ajustes} produziu valores não finitos na versão {v}.")
        versoes[v] = {
            "raio": numero(np.abs(np.linalg.eigvals(ctrl["Aa"] - ctrl["Ba"] @ K)).max()),
            "cond_H": numero(np.linalg.cond(ctrl["H"]), 6),
            "restricoes": int(restr["A"].shape[0]) if restr is not None else 0,
            "metricas": metricas(nb, res, p),
            "series": {"L": lista(res["X"][::SALTO, 0], 10), "T": lista(res["X"][::SALTO, 1], 10),
                       "Fi": lista(res["U"][::SALTO, 0], 10), "Fv": lista(res["U"][::SALTO, 1], 10)},
        }
        if v == "MPC-FF":
            versoes[v]["K_ff"] = lista(-K[:, -1])
    caso["versoes"] = versoes
    return caso, nb, cen


def tabela_da_saida(celula, legenda):
    """Linhas da tabela (Styler em HTML) com a legenda dada, nas saídas gravadas no notebook."""
    for saida in celula.get("outputs", []):
        texto = "".join(saida.get("data", {}).get("text/html", ""))
        if legenda not in texto:
            continue
        linhas = []
        for linha in re.findall(r"<tr>(.*?)</tr>", texto, flags=re.S):
            celulas = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip()
                       for c in re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", linha, flags=re.S)]
            linhas.append(celulas)
        return linhas
    raise RuntimeError(f"Tabela {legenda!r} não encontrada nas saídas do notebook.")


def conferir_com_saidas(caso):
    """O caso padrão refeito aqui repete a tabela de desempenho gravada na seção 4.2 do notebook."""
    celula = next(c for c in celulas_de_codigo() if "def iae(" in "".join(c["source"]))
    linhas = tabela_da_saida(celula, "Desempenho das três versões")
    chaves = ["erro_L_antes_T", "erro_T_antes_Ti", "pico_T_apos_Ti", "iae_T_apos_Ti", "erro_T_fim", "iae_T", "iae_L"]
    for linha in linhas:
        if linha and linha[0] in VERSOES:
            m = caso["versoes"][linha[0]]["metricas"]
            for chave, texto in zip(chaves, linha[1:8]):
                if abs(m[chave] - float(texto)) > 6e-5:
                    raise AssertionError(f"{linha[0]} {chave}: {m[chave]} no script × {texto} no notebook")
            faixa = f'{m["Fi_min"]:.2f} – {m["Fi_max"]:.2f}', f'{m["Fv_min"]:.2f} – {m["Fv_max"]:.2f}'
            if tuple(linha[8:10]) != faixa:
                raise AssertionError(f"{linha[0]} faixas: {faixa} no script × {linha[8:10]} no notebook")


def diferencas_control():
    """Maior diferença entre "mão" e a biblioteca control em cada sinal, sem e com restrições (saídas gravadas)."""
    saida = {}
    for chave, marca, legenda in (("sem_restricoes", "def iae(", "Maior diferença entre"),
                                  ("com_restricoes", "Mão × control com restrições", "Com restrições: maior diferença")):
        celula = next(c for c in celulas_de_codigo() if marca in "".join(c["source"]))
        linhas = tabela_da_saida(celula, legenda)
        saida[chave] = {linha[0]: [float(v) for v in linha[1:5]] for linha in linhas if linha and linha[0] in VERSOES}
        if set(saida[chave]) != set(VERSOES):
            raise RuntimeError(f"Tabela {legenda!r} incompleta nas saídas do notebook.")
    return saida


def montar_dados():
    referencias = []
    for nome, ajustes in CASOS_REFERENCIA.items():
        caso, nb, cen = calcular_caso(ajustes)
        if not ajustes:
            # O cenário montado com os campos do laboratório é o de cenario_estudo() do notebook.
            estudo = nb["cenario_estudo"]()
            for chave in ("t", "r", "d", "x0"):
                assert np.allclose(estudo[chave], cen[chave], rtol=0, atol=1e-12), chave
            conferir_com_saidas(caso)
            versoes = {"python-control": nb["ct"].__version__, "numpy": np.__version__, "scipy": scipy.__version__,
                       "sympy": nb["sp"].__version__, "quadprog": version("quadprog")}
        referencias.append({"nome": nome, **caso})
    return {
        "origem": "docs/downloads/notebooks/mpc-visao-geral.ipynb",
        "versoes": versoes,
        "padrao": PADRAO,
        "salto": SALTO,
        "control": diferencas_control(),
        "referencias": referencias,
    }


def ler_dados_gravados(caminho=SAIDA):
    texto = caminho.read_text(encoding="utf-8")
    return json.loads(texto[texto.index("{"):texto.rindex("}") + 1])


def main():
    dados = montar_dados()
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    SAIDA.write_text(
        "// Gerado por estudos/gerar_mpc.py a partir do notebook do MPC no tanque aquecido. Não editar.\n"
        f"export const DADOS = {texto};\n", encoding="utf-8", newline="\n")
    print(f"Dados do laboratório gravados em {SAIDA.relative_to(RAIZ)} "
          f"({len(dados['referencias'])} casos de referência, {SAIDA.stat().st_size/1024:.0f} kB).")
    for caso in dados["referencias"]:
        resumo = " | ".join(
            f"{v}: IAE de T após Tᵢ = {m['iae_T_apos_Ti']:.4f}, ativas = {m['amostras_ativas']}, "
            f"inviáveis = {m['amostras_inviaveis']}"
            for v, m in ((v, caso["versoes"][v]["metricas"]) for v in VERSOES))
        print(f"  {caso['nome']}: {resumo}")


if __name__ == "__main__":
    main()
