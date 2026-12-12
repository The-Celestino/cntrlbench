"""Diagnostica identificação sem alterar notebooks, dados publicados ou tolerâncias."""
import argparse
from contextlib import chdir, redirect_stdout
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import sys

os.environ.setdefault('MPLBACKEND', 'Agg')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
import scipy
from scipy import optimize
import matplotlib.pyplot as plt

RAIZ = Path(__file__).resolve().parents[1]
FONTES = {'cascata': ('01_controle_cascata', 'candidatos'),
          'seletivo': ('05_controle_seletivo', 'candidatos_modelo'),
          'smith': ('06_tempo_morto_smith', 'candidatos')}

def serializar(v):
    if isinstance(v, np.ndarray): return v.tolist()
    if isinstance(v, np.generic): return v.item()
    raise TypeError(type(v).__name__)

def executar(assunto, referencia=None, passo=None, jac=None):
    pasta, chave = FONTES[assunto]
    caminho = f'estrategias/{pasta}/toolbox.ipynb'
    dados = (subprocess.check_output(['git', 'show', f'{referencia}:{caminho}'], cwd=RAIZ)
             if referencia else (RAIZ/caminho).read_bytes())
    nb = json.loads(dados)
    fontes = [''.join(c['source']) for c in nb['cells'] if c['cell_type']=='code']
    registros=[]
    original=optimize.least_squares
    def instrumentar(fun, x0, *args, **kwargs):
        if passo is not None: kwargs['diff_step']=passo
        if jac is not None: kwargs['jac']=jac
        resultado=original(fun, x0, *args, **kwargs)
        registros.append({'x0':np.asarray(x0), 'x':resultado.x, 'custo':resultado.cost,
                          'otimalidade':resultado.optimality, 'avaliacoes':resultado.nfev,
                          'estado':resultado.status, 'mensagem':resultado.message})
        return resultado
    contexto={'__name__':'diagnostico_identificacao'}
    try:
        optimize.least_squares=instrumentar
        with tempfile.TemporaryDirectory(prefix='cntrlbench-identificacao-') as pasta, chdir(pasta), redirect_stdout(io.StringIO()):
            for fonte in fontes:
                codigo='\n'.join(l for l in fonte.splitlines() if not l.lstrip().startswith(('%','!pip')))
                exec(compile(codigo,caminho,'exec'),contexto)
                plt.close('all')
                if chave in contexto and contexto[chave]: break
            arquivos={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in Path('.').rglob('*.csv')}
    finally:
        optimize.least_squares=original
    candidatos=contexto[chave]
    if assunto=='smith': candidatos={'temperatura':candidatos}
    metricas={}
    for canal,modelos in candidatos.items():
        ensaio=(contexto['ensaio_validacao'] if assunto=='smith' else contexto['ensaios'][canal]['validacao'])
        metricas[canal]={nome:{'modelo':m,'validacao':contexto['avaliar_modelo'](m,ensaio)} for nome,m in modelos.items()}
    return {'assunto':assunto,'ref':referencia or 'worktree','numpy':np.__version__,'scipy':scipy.__version__,
            'python':sys.version.split()[0],'diff_step':passo,'jac':jac,'sha256_codigo':hashlib.sha256('\n'.join(fontes).encode()).hexdigest(),
            'sha256_dados':arquivos,'modelos':metricas,'otimizacoes':registros}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--assunto',choices=FONTES,required=True)
    p.add_argument('--ref')
    p.add_argument('--diff-step',type=float)
    p.add_argument('--jac',choices=['2-point','3-point'])
    p.add_argument('--saida',type=Path,required=True)
    a=p.parse_args()
    resultado=executar(a.assunto,a.ref,a.diff_step,a.jac)
    a.saida.write_text(json.dumps(resultado,default=serializar,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(a.assunto,resultado['numpy'],resultado['scipy'],'diff_step',a.diff_step,'OK',a.saida)

if __name__=='__main__': main()
