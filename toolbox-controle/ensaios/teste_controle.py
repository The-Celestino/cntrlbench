"""Verificações matemáticas das ferramentas didáticas."""
import ast
import json
from pathlib import Path
import shutil
import subprocess
import unittest

import numpy as np

from controle import (simular, inferencial_corrigir as correct, inferencial_simular as run,
                      inferencial_metricas as metrics, inferencial_desempenho as performance,
                      inferencial_varredura as sweep)
from piloto.circuito_rlc_lqi import modelo_rlc, projetar_lqi, simular as simular_piloto


class EnsaiosControle(unittest.TestCase):
    def test_cascata_e_feedforward_rejeitam_carga_nominal(self):
        for nome in ("cascata", "feedforward"):
            with self.subTest(nome=nome):
                resultado = simular(nome, {})
                convencional, compensado = (metrica["valor"] for metrica in resultado["metricas"])
                self.assertLess(compensado, convencional)

    def test_smith_equivale_ao_pi_sem_atraso(self):
        resultado = simular("smith", {"atraso": 0})
        np.testing.assert_allclose(
            resultado["series"][1]["valores"], resultado["series"][2]["valores"], atol=1e-12
        )
        iae_pi, iae_smith, _ = simular("smith", {})["metricas"]
        self.assertLess(iae_smith["valor"], iae_pi["valor"])

    def test_alocacao_confirma_polos(self):
        resultado = simular("polos", {"velocidade": 2})
        self.assertAlmostEqual(resultado["metricas"][0]["valor"], -0.2, places=10)
        self.assertLess(resultado["metricas"][1]["valor"], 1e-10)

    def test_observador_reduz_erro(self):
        resultado = simular("observador", {"erro_inicial": 2})
        self.assertAlmostEqual(resultado["metricas"][0]["valor"], np.sqrt(12))
        self.assertLess(resultado["metricas"][1]["valor"], 1e-6)

    def test_lqi_reproduz_a_porta_do_original_via_metodo_distinto(self):
        resultado = simular("lqi", {})
        tempo = np.asarray(resultado["tempo"])
        a, b, c = modelo_rlc(20, 0.5, 2)
        tensao, comando, _ = simular_piloto(a, b, c, projetar_lqi(a, b, c), tempo, 10)
        np.testing.assert_allclose(resultado["series"][1]["valores"], tensao, atol=1e-7)
        np.testing.assert_allclose(resultado["series"][2]["valores"], comando, atol=1e-7)

    def test_robustez_confirma_eixo_e_faixa(self):
        resultado = simular("robustez", {"resistencia_minima": 0.5, "resistencia_maxima": 5})
        self.assertEqual(resultado["tempo"][0], 0.5)
        self.assertEqual(resultado["tempo"][-1], 5)
        self.assertEqual(resultado["eixo"], "Resistência (Ω)")

    def test_identificacao_recupera_verdade_sem_ruido(self):
        resultado = simular("identificacao", {"ruido": 0})
        valores = [metrica["valor"] for metrica in resultado["metricas"]]
        np.testing.assert_allclose(valores[:2], [1.6, 4.2], rtol=1e-7)
        self.assertLess(valores[2], 1e-7)

    def test_faixa_dividida_reparte_comando_sem_abertura_simultanea(self):
        resultado = simular("faixa_dividida", {"referencia": 2.5})
        calor, frio = (np.array(serie["valores"]) for serie in resultado["series"][2:])
        self.assertTrue(np.all((0 <= calor) & (calor <= 1)))
        self.assertTrue(np.all((0 <= frio) & (frio <= 1)))
        self.assertTrue(np.all(calor * frio == 0))
        self.assertTrue(np.any(calor > 0) and np.any(frio > 0))

    def test_parametros_da_previa_alteram_respostas(self):
        nominal = simular("cascata", {})
        atuador_lento = simular("cascata", {"tau_atuador": 7})
        self.assertNotEqual(nominal["series"][3]["valores"], atuador_lento["series"][3]["valores"])
        self.assertAlmostEqual(nominal["metricas"][1]["valor"], 0.27325, places=5)
        nominal = simular("faixa_dividida", {})
        referencia_alta = simular("faixa_dividida", {"referencia": 2.5})
        self.assertEqual(nominal["metricas"][1]["valor"], 0)
        self.assertGreater(referencia_alta["metricas"][1]["valor"], 0)

    def test_limite_cruzado_reproduz_o_deficit_do_notebook(self):
        nominal = simular("limite_cruzado", {})
        sem_limite, com_limite = (item["valor"] for item in nominal["metricas"])
        self.assertAlmostEqual(sem_limite, 1.1384875, places=6)
        self.assertEqual(com_limite, 0)
        margem_livre, margem_limitada = (np.array(item["valores"]) for item in nominal["series"][:2])
        self.assertLess(np.min(margem_livre), 0)
        self.assertGreaterEqual(np.min(margem_limitada), -1e-12)
        ar_rapido = simular("limite_cruzado", {"tau_ar": 2})
        self.assertLess(ar_rapido["metricas"][0]["valor"], sem_limite)

    def test_seletivo_reduz_violacao(self):
        resultado = simular("seletivo", {})
        sem, com = (metrica["valor"] for metrica in resultado["metricas"])
        self.assertLess(com, sem)
        self.assertLess(com, 1e-8)

    def test_dados_sao_serializaveis_e_parametros_invalidos_sao_reportados(self):
        for nome in (
            "cascata", "feedforward", "smith", "polos", "observador",
            "lqi", "robustez", "identificacao", "faixa_dividida", "seletivo", "limite_cruzado",
        ):
            with self.subTest(nome=nome):
                resultado = simular(nome, {})
                json.dumps(resultado, allow_nan=False)
                for serie in resultado["series"]:
                    self.assertEqual(len(serie["valores"]), len(resultado["tempo"]))
        with self.assertRaisesRegex(ValueError, "finito|entre"):
            simular("cascata", {"referencia": float("nan")})
        with self.assertRaisesRegex(ValueError, "máxima"):
            simular("robustez", {"resistencia_minima": 5, "resistencia_maxima": 3})


class TesteInferencial(unittest.TestCase):
    def test_correcao_escalar(self):
        r=correct(42,9)
        for k,v in {'x':10.64,'p':1.44,'k':.32,'s':25,'innovation':2}.items():
            self.assertAlmostEqual(r[k],v)
        self.assertLess(correct(42,100)['k'],r['k'])

    def test_regressao_publicada(self):
        for delay,drift,expected in [(8,2,(72.19027,50.72418)),(0,6,(39.03203,79.65998))]:
            for mode,v in zip(('laboratorio','inferencial'),expected):
                self.assertAlmostEqual(performance(run(mode,delay=delay,drift=drift))['iae'],v,places=5)
        sim=run('aberta')
        self.assertEqual(metrics(sim)['n'],6)
        self.assertAlmostEqual(metrics(sim,'raw')['rmse'],.58054,places=5)
        self.assertAlmostEqual(metrics(sim)['rmse'],.25576,places=5)

    def test_causalidade_e_separacao(self):
        sim=run('aberta',delay=8)
        self.assertTrue(all(r['offset']==0 for r in sim['data'][:8]))
        for s in sim['labs']:
            self.assertEqual(s['release'],s['t']+8)
            if s['role']=='validação' and s['release']<121:
                self.assertEqual(sim['data'][s['release']]['offset'],sim['data'][s['release']-1]['offset'])
        off=run('aberta',adjust=False)
        self.assertTrue(all(r['offset']==0 for r in off['data']))
        self.assertEqual(metrics(off,'raw'),metrics(off,'pred'))
        # O comando de laudo não muda antes da liberação da primeira amostra afetada pela carga.
        lab=run('laboratorio',delay=8)
        self.assertTrue(all(r['u']==0 for r in lab['data'][:48]))

    def test_limites_e_robustez(self):
        sim=run('inferencial',limit=1)
        self.assertTrue(all(abs(r['u'])<=1 and r['p']>=0 for r in sim['data']))
        self.assertEqual(performance(sim,1)['saturation'],72)
        grid=sweep()
        self.assertEqual(len(grid),30)
        self.assertEqual(sum(r['delta']>0 for r in grid),18)
        self.assertTrue(any(r['delta']<0 for r in grid))
        for kwargs in ({'delay':1.5},{'r':0},{'slope_scale':2},{'ki':0}):
            with self.assertRaises(ValueError):run('inferencial',**kwargs)

    @unittest.skipUnless(shutil.which('node'),'Node.js necessário para paridade JS')
    def test_paridade_python_js(self):
        # Compara todas as trajetórias, laudos e indicadores, não apenas IAE.
        cases=[{},dict(delay=0,drift=6),dict(delay=40,drift=-6,noise_scale=3,lab_noise=.5,slope_scale=.7,plant_rate=.08,limit=1,q=.01,r=4,alpha=.8,ki=.1),dict(adjust=False),dict(noise_scale=0,white_sigma=.6,white_seed=42)]
        modes=['aberta','laboratorio','inferencial','temperatura']
        js=Path(__file__).resolve().parents[1]/'site/inferencial.js'
        src=f"import {{run,performance,metrics,sweep}} from {json.dumps(js.as_uri())}; const cases={json.dumps(cases)}, modes={json.dumps(modes)};console.log(JSON.stringify(cases.map(c=>modes.map(m=>{{const s=run(m,c);return [s,performance(s,c.limit),metrics(s)];}}))));"
        got=json.loads(subprocess.check_output(['node','--input-type=module','-e',src],text=True))
        def compare(a,b):
            if isinstance(a,dict):
                self.assertEqual(set(a),set(b))
                for k in a:compare(a[k],b[k])
            elif isinstance(a,list):
                self.assertEqual(len(a),len(b))
                for x,y in zip(a,b):compare(x,y)
            elif isinstance(a,(float,int)):self.assertAlmostEqual(a,b,places=8)
            else:self.assertEqual(a,b)
        for c,res in zip(cases,got):
            for m,v in zip(modes,res):
                s=run(m,**c);compare([s,performance(s,c.get('limit',4)),metrics(s)],v)


class EnsaiosAdaptativo(unittest.TestCase):
    def test_linearizacao_em_cinco_niveis(self):
        from modelagem import ADAPT_NIVEIS, adaptativo_modelo
        for h in ADAPT_NIVEIS:
            K, tau, kc, ki = adaptativo_modelo(h)
            A = lambda x: np.pi*(x/6)**2
            q = .8*np.sqrt(h)
            f = lambda x,u: (u-.8*np.sqrt(x))/A(x)
            eps = 1e-5
            a = (f(h+eps,q)-f(h-eps,q))/(2*eps)
            b = (f(h,q+eps)-f(h,q-eps))/(2*eps)
            np.testing.assert_allclose([a,b],[-1/tau,K/tau],rtol=1e-7)
            np.testing.assert_allclose([kc,ki],[tau/(K*12),kc/tau])

    def test_equilibrio_e_interpolacao_limitada(self):
        from modelagem import adaptativo_ensaio, adaptativo_modelo
        for h in (3,4.5,6,7.5,9):
            s = adaptativo_ensaio(True,nivel=h,referencia=h,duracao=1.)
            np.testing.assert_allclose(s['nivel'],h,atol=1e-10)
            np.testing.assert_allclose(s['kc'],adaptativo_modelo(h)[2])
        for h,vies,extremo in [(3,-.5,3),(9,.5,9)]:
            s=adaptativo_ensaio(True,nivel=h,referencia=h,vies=vies,duracao=.01)
            self.assertAlmostEqual(s['kc'][0],adaptativo_modelo(extremo)[2])

    def test_travessia_balanco_e_convergencia(self):
        from modelagem import adaptativo_ensaio, adaptativo_metricas, ADAPT_QMAX
        p=dict(nivel=3,referencia=9,retorno=4,duracao=300)
        f,a=[adaptativo_ensaio(m,**p) for m in (False,True)]
        self.assertAlmostEqual(adaptativo_metricas(f)['iae'],145.6339,places=3)
        self.assertAlmostEqual(adaptativo_metricas(a)['iae'],136.738,places=2)
        self.assertGreater(np.ptp(a['kc']),.4)
        for m,s in ((False,f),(True,a)):
            self.assertLess(abs(s['residuo_volume']),1e-8)
            self.assertTrue(np.all((s['vazao']>=0)&(s['vazao']<=ADAPT_QMAX)))
            fino=adaptativo_ensaio(m,**p,passo=.005)
            self.assertLess(np.max(abs(s['nivel']-fino['nivel'][::2])),.001)

    def test_limite_vies_e_retomada(self):
        from modelagem import adaptativo_ensaio, adaptativo_metricas
        s=adaptativo_ensaio(True,nivel=6,referencia=6.6,limite=1.98)
        self.assertAlmostEqual(s['nivel'][-1],(1.98/.8)**2,places=2)
        s=adaptativo_ensaio(True,nivel=6,referencia=6.6,vies=.2)
        self.assertAlmostEqual(s['nivel'][-1],6.4,places=2)
        p=dict(nivel=3,referencia=9,retorno=4,duracao=300,limite=2.1)
        a,b=[adaptativo_metricas(adaptativo_ensaio(True,**p,antiwindup=aw)) for aw in (True,False)]
        self.assertLess(a['iae'],b['iae'])
        self.assertLess(abs(a['erro_final']),abs(b['erro_final']))

    def test_interface_legada_do_tanque_conico(self):
        from modelagem import simular_adaptativo, adaptativo_ensaio
        r=simular_adaptativo({})
        s=adaptativo_ensaio(True,nivel=3,referencia=9,retorno=4,duracao=300)
        np.testing.assert_allclose(r['series'][2]['valores'],s['nivel'][::10])
        self.assertEqual(r['unidade_tempo'],'min')
        self.assertEqual(len(r['tempo']),3001)
        with self.assertRaises(ValueError): simular_adaptativo({'retorno':2})
        with self.assertRaises(ValueError): simular_adaptativo({'lambda':0})

    def test_modelo_de_bancada_do_notebook_e_toolbox(self):
        """A simulação instalada acompanha o caderno principal em cm e segundos."""
        import pandas as pd

        raiz = Path(__file__).resolve().parents[2]
        caderno = json.loads((raiz/'docs/downloads/notebooks/adaptativo.ipynb').read_text(encoding='utf-8'))
        celulas = [ast.parse(''.join(c['source'])) for c in caderno['cells'] if c['cell_type']=='code']
        nos = []
        for arvore in celulas:
            for no in arvore.body:
                if isinstance(no, ast.Assign) and any(isinstance(t, ast.Tuple) and any(isinstance(x, ast.Name) and x.id=='ALPHA' for x in t.elts) for t in no.targets):
                    nos.append(no)
                elif isinstance(no, ast.FunctionDef) and no.name in {'vol','nivel','modelo','simular'}:
                    nos.append(no)
        escopo = {'np':np, 'pd':pd}
        exec(compile(ast.Module(body=nos,type_ignores=[]),'<caderno adaptativo>','exec'),escopo)
        previsto = escopo['simular'](True)
        js = raiz/'toolbox-controle/site/adaptativo-piloto.js'
        codigo = f'import {{simularAdaptativo}} from {json.dumps(js.as_uri())}; const a=simularAdaptativo(true); console.log(JSON.stringify([a.dados[0],a.dados[80],a.dados[660],a.dados[920],a.dados[1799]]));'
        linhas = json.loads(subprocess.check_output(['node','--experimental-default-type=module','--input-type=module','-e',codigo],text=True))
        for indice, linha in zip((0,80,660,920,1799),linhas):
            for campo in ('t','r','h','hm','q','kp','ki','L','dq','dV','balanco'):
                self.assertAlmostEqual(previsto.iloc[indice][campo],linha[campo],places=8,msg=f'{indice}: {campo}')


class EnsaiosLaboratoriosComparativos(unittest.TestCase):
    def test_parametros_adicionais_e_publicacao(self):
        if not shutil.which('node'):
            self.skipTest('Node.js não disponível')
        raiz = Path(__file__).resolve().parents[2]
        site = raiz / 'toolbox-controle/site'
        if (raiz / 'docs').is_dir():
            for nome in ('adaptativo-piloto.js', 'inferencial-flash.js', 'laboratorio-comparativo.js', 'restricoes.js', 'multivariavel.js', 'projeto-estados.js'):
                self.assertEqual((site / nome).read_bytes(), (raiz / 'docs' / nome).read_bytes())
        codigo = f'''
        import assert from 'node:assert/strict';
        import {{simularAdaptativo as A}} from {json.dumps((site/'adaptativo-piloto.js').as_uri())};
        import {{simularInferencial as I}} from {json.dumps((site/'inferencial-flash.js').as_uri())};
        const a=A(true), b=A(true,{{h0:18.5,r1:20.5,r2:20.5,r3:20.5,duracao:300,atraso:0}});
        assert(Math.abs(a.metricas.iae-5069.315684212913)<1e-8);
        assert.equal(b.dados.length,600); assert.equal(b.dados[0].h,18.5);
        assert.equal(b.dados[80].r,20.5); assert.equal(b.dados[80].qa,b.dados[80].q);
        assert.notEqual(A(true,{{R:25}}).dados[0].kp,a.dados[0].kp);
        const i=I(), j=I({{modo:'TP',dp:0,ref:.49,tRef:30,duracao:60,massa:7}});
        assert(Math.abs(i.metricas.IAE-0.7731219547340462)<1e-8);
        assert.equal(j.dados.length,601); assert.equal(j.dados[300].r,.49);
        assert(j.dados.every(d=>d.P===1.01325));
        for(const ensaio of [a,b,i,j]) assert(Object.values(ensaio.metricas).every(Number.isFinite));
        '''
        subprocess.check_call(['node','--experimental-default-type=module','--input-type=module','-e',codigo])


    def test_restricoes_multivariavel_padronizados(self):
        if not shutil.which('node'):
            self.skipTest('Node.js não disponível')
        site = Path(__file__).resolve().parents[1] / 'site'
        codigo = f'''
        import assert from 'node:assert/strict';
        import {{simularRestricoes as R}} from {json.dumps((site/'restricoes.js').as_uri())};
        import {{simularMultivariavel as M, rgaMultivariavel as RGA}} from {json.dumps((site/'multivariavel.js').as_uri())};
        const a=R(), b=R({{modo:'livre',entradaCarga:0}});
        assert(Math.abs(a.metricas.iae-5.016869276887211)<1e-10);
        assert.equal(a.dados.length,2401); assert.equal(a.metricas.completo,true);
        assert.equal(b.metricas.completo,false); assert(b.dados.length<a.dados.length);
        assert(a.dados.some(d=>d.ativo===1)); assert(a.dados.every(d=>d.piso===.3));
        const m=M(), n=M({{refTopo:0,refFundo:1,carga:0,inicio:30,duracao:200}});
        assert(Math.abs(m.casos[0].iae[0]-68.6950078054093)<1e-10);
        assert(Math.abs(m.casos[1].iae[0]-35.442866691200706)<1e-10);
        assert.equal(n.t.length,2001); assert.deepEqual(n.r[300],[0,1]);
        assert.deepEqual(M({{cenario:'fundo'}}),M({{refTopo:0,refFundo:1,carga:0}}));
        const r=RGA(); assert(Math.abs(r[0][0]-2.009386632141123)<1e-12);
        assert(Math.abs(r[0][0]+r[0][1]-1)<1e-12);
        assert.notDeepEqual(RGA({{k11:10}}),r);
        assert.throws(()=>RGA({{k11:0,k12:0}}));
        '''
        subprocess.check_call(['node','--experimental-default-type=module','--input-type=module','-e',codigo])


    def test_regulador_observador_padronizados(self):
        if not shutil.which('node'):
            self.skipTest('Node.js não disponível')
        site = Path(__file__).resolve().parents[1] / 'site'
        codigo = f''' 
        import assert from 'node:assert/strict';
        import {{simularEstados as S, projetoEstadosNominal as P, mistura}} from {json.dumps((site/'projeto-estados.js').as_uri())};
        const a=S('regulador'), b=S('observador',{{vel:10}}), c=S('servo',{{limite:30}});
        assert(Math.abs(a.iae-74.0580060990965)<1e-10);
        assert(Math.abs(b.iae-.2656882437407978)<1e-10);
        assert(Math.abs(c.iae-1.3908042692786629)<1e-10);
        assert.deepEqual(P('observador',{{p1:-10,p2:-10,p3:-10,o1:-10,o2:-10,o3:-10}}).L,[24,151,-27]);
        const z=P('observador',{{p1:-2,p2:-3,p3:-4,o1:-5,o2:-6,o3:-7}});
        assert(z.erroK<1e-10 && z.erroL<1e-10);
        const d=S('regulador',{{polos:[-1,-2,-3],estadoInicial:[2,0,-1],duracao:10}});
        assert.equal(d.rows.length,1001); assert.equal(d.rows[0].y,2); assert.equal(d.rows[0].x3,-1);
        const e=S('observador',{{vel:10,estimativaInicial:[.5,.2,.1],limitarObs:true,limite:3}});
        assert.equal(e.rows[0].estimado,.5); assert.equal(e.rows[0].hat2,.2); assert(e.rows.every(r=>Math.abs(r.u)<=3));
        assert.throws(()=>S('regulador',{{duracao:1e9}})); assert.equal(mistura().qa,55);
        '''
        subprocess.check_call(['node','--experimental-default-type=module','--input-type=module','-e',codigo])


    def test_servo_otimizacao_padronizados(self):
        if not shutil.which('node'):
            self.skipTest('Node.js não disponível')
        site = Path(__file__).resolve().parents[1] / 'site'
        codigo = f'''
        import assert from 'node:assert/strict';
        import {{simularEstados as S, mistura as M, ganhoServo as G}} from {json.dumps((site/'projeto-estados.js').as_uri())};
        const a=S('servo',{{limite:30}});
        assert(Math.abs(a.iae-1.3908042692786629)<1e-10);
        const b=S('servo',{{limite:15,angInicial:1,instante:2,refInicial:0,duracao:10}});
        assert.equal(b.rows[0].aux,1); assert.equal(b.rows[0].r,0); assert.equal(b.rows[400].r,1);
        assert(b.rows.every(r=>Math.abs(r.u)<=15)); assert.notDeepEqual(G(.8),G());
        const c=S('servo',{{limite:15,pararForaLinear:true}});
        assert(c.rows.at(-1).t<10 && c.maxAux>=30 && c.maxAux<32);
        assert.equal(M().qa,55); assert.equal(M().custo,38);
        assert(Math.abs(M({{robusto:true}}).qa-375/7)<1e-10);
        assert.equal(M({{capA:39}}),null); assert.equal(M({{capA:46,robusto:true}}),null);
        assert.equal(M({{cA:.6,cB:.2}}).qa, M().lo);
        assert.equal(M({{a:.25,b:.25,da:0,db:0,robusto:true}}).qa,55);
        assert.equal(M({{a:.1,b:.1}}),null);
        assert.deepEqual(M({{da:0,db:0,robusto:true}}),M());
        '''
        subprocess.check_call(['node','--experimental-default-type=module','--input-type=module','-e',codigo])


if __name__ == "__main__":
    unittest.main()
