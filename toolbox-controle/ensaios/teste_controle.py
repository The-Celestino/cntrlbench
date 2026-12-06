"""Verificações matemáticas das ferramentas didáticas."""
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
        cases=[{},dict(delay=0,drift=6),dict(delay=40,drift=-6,noise_scale=3,lab_noise=.5,slope_scale=.7,plant_rate=.08,limit=1,q=.01,r=4,alpha=.8,ki=.1),dict(adjust=False)]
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


if __name__ == "__main__":
    unittest.main()
