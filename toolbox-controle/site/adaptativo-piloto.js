import {montarComparativo} from "./laboratorio-comparativo.js";
export function simularAdaptativo(escalonado,{lam=25,fator=1,ruido=0,vies=0,qmax=400,carga=35,dt=.5,H=73,R=19.25,k=22,atraso=1,h0=20,r1=50,r2=18,r3=40,t1=40,t2=330,t3=620,tFator=400,tCarga=460,fimCarga=510,duracao=900,fixo=40,seed0=17,entrada=0,tEntrada=400}={}){
 const a=4.578*(H/73)**2*(19.25/R)**2;let h=h0,v=h**3/(3*a),I=Math.min(qmax,k*Math.sqrt(h)),seed=seed0,last=I,clipping=0;const fila=Array(Math.round(atraso/dt)).fill(I),dados=[];
 for(let i=0;i<Math.round(duracao/dt);i++){
 const t=i*dt,r=t<t1?h0:t<t2?r1:t<t3?r2:r3;
 seed=(Math.imul(1664525,seed)+1013904223)>>>0;
 const hm=h+vies+ruido*(2*seed/4294967296-1),e=r-hm,hs=escalonado?Math.max(10,Math.min(Math.min(60,H),hm)):fixo,K=2*Math.sqrt(hs)/k,tau=2*hs**2.5/(a*k),kp=tau/(K*(lam+atraso)),ki=kp/tau;
 const raw=kp*e+I,q=Math.max(0,Math.min(qmax,raw));I+=dt*(ki*e+(q-raw)/lam);
 const comandoAtrasado=fila.length?fila.shift():q;if(atraso>0)fila.push(q);const qa=Math.max(0,comandoAtrasado+(t>=tEntrada?entrada:0)),L=t>=tCarga&&t<fimCarga?carga:0,kout=k*(t>=tFator?fator:1),balanco=dt*(qa-kout*Math.sqrt(h)-L),vn=v+balanco,vc=Math.max(0,Math.min(H**3/(3*a),vn));
 clipping+=Math.abs(vc-vn);dados.push({t,r,h,hm,q,kp,ki,L,qa,dq:Math.abs(q-last),sat:q===0||q===qmax,dV:vc-v,balanco});last=q;v=vc;h=Math.cbrt(3*a*v);
 }
 const sum=f=>dados.reduce((s,d)=>s+f(d),0);return {dados,metricas:{iae:dt*sum(d=>Math.abs(d.r-d.h)),tv:sum(d=>d.dq),sat:dt*sum(d=>+d.sat),fora:dt*sum(d=>+(d.h<10||d.h>Math.min(60,H))),clipping}};
}

export function montarAdaptativoPiloto(el){
 return montarComparativo(el,{
 id:'adaptativo',lateral:true,abaInicial:'0',tempo:'s',casos:[['fixo','PI fixo'],['escalonado','PI escalonado']],
 grupos:[['Planta simulada', [['H','Altura H','cm',73,60,120,.5],['R','Raio R','cm',19.25,10,40,.25],['k','Coeficiente de descarga','cm⁵ᐟ²/s',22,10,40,.5],['atraso','Atraso do atuador','s',1,0,10,.5]]],
 ['Sintonia PI-IMC',[['lam','IMC λ','s',35,10,100,1],['fixo','Nível de sintonia fixa','cm',40,10,60,.5]]],
 ['Referências',[['h0','Nível inicial','cm',20,10,60,.5],['r1','Primeira referência','cm',50,10,60,.5],['t1','Instante da primeira','s',40,0,1800,5],['r2','Segunda referência','cm',18,10,60,.5],['t2','Instante da segunda','s',330,0,1800,5],['r3','Terceira referência','cm',40,10,60,.5],['t3','Instante da terceira','s',620,0,1800,5]]],
 ['Cargas e desajuste',[['fator','Fator de descarga','×',1,.7,1.3,.05],['tFator','Instante do desajuste','s',400,0,1800,5],['carga','Descarga auxiliar','cm³/s',35,0,60,5],['tCarga','Início da carga','s',460,0,1800,5],['fimCarga','Fim da carga','s',510,0,1800,5],['entrada','Perturbação de entrada','cm³/s',0,-60,60,5],['tEntrada','Instante da perturbação','s',400,0,1800,5]]],
 ['Instrumentação',[['ruido','Amplitude do ruído uniforme','cm',0,0,1,.1],['vies','Viés do nível','cm',0,-1,1,.1],['seed0','Semente do ruído','',17,0,2147483647,1]]],
 ['Comando e simulação',[['qmax','Vazão máxima','cm³/s',400,100,500,25],['duracao','Duração','s',900,50,1800,5]]]],
 cenarios:[['Sequência completa · λ = 35 s',{}],['Exemplo original do notebook · λ = 25 s',{lam:25}],['Região baixa — degrau de 2 cm',{lam:25,h0:18.5,r1:20.5,t1:40,t2:330,t3:620,r2:20.5,r3:20.5,carga:0,duracao:300}],['Região alta — degrau de 2 cm',{lam:25,h0:52.5,r1:54.5,r2:54.5,r3:54.5,carga:0,duracao:600}],['Carga e desajuste',{fator:1.2,carga:50}],['Sensor com viés e ruído',{vies:.5,ruido:.5}],['Limite de vazão',{qmax:150}]],
 validar:p=>{if(p.t1>p.t2||p.t2>p.t3||p.tCarga>p.fimCarga)throw Error('Confira a ordem dos instantes de referência e de carga.');},
 sintonia:(p,tabela)=>{if(!Object.values(p).every(Number.isFinite)||p.lam<=0||p.k<=0||p.R<=0)return '';const a=4.578*(p.H/73)**2*(19.25/p.R)**2;const linha=(nome,h)=>{const K=2*Math.sqrt(h)/p.k,tau=2*h**2.5/(a*p.k),kp=tau/(K*(p.lam+p.atraso));return [nome,h,K,tau,kp,kp/tau];};return '<details class="sl-experimente"><summary>Ver sintonia PI-IMC calculada</summary>'+tabela('Ganhos locais (escalonamento analítico contínuo)',['Caso','h (cm)','K (s/cm²)','Ti = τ (s)','Kc (cm²/s)','Ki (cm²/s²)'],[linha('Fixo',p.fixo),...[10,20,40,60].map(h=>linha('Escalonado',h))])+'</details>';},
 simular:(id,p)=>simularAdaptativo(id==='escalonado',p),
 graficosCompactos: true,
 graficos: [
  ["Nível do tanque e medição","Nível (cm)",[["h","Nível real"],["hm","Leitura do sensor"]],true,{
   compararMedicao:["h","hm"],
   nota:"A linha contínua é o nível real. O sensor soma viés e ruído uniforme à medição. A linha tracejada aparece apenas quando a leitura difere do nível real.",
  }],
  ["Comando ao atuador","Vazão (cm³/s)",[["q",""]],[],{"limite":{"nome":"Máximo do atuador","campo":"qmax"}}],
  ["Entrada após o atuador","Vazão (cm³/s)",[["qa",""]]],
  ["Descarga auxiliar","Vazão (cm³/s)",[],[["L","Carga aplicada"]]],
  ["Ganho proporcional","Kc (cm²/s)",[["kp",""]]],
  ["Ganho integral","Ki (cm²/s²)",[["ki",""]]],
 ],
 metricas:[['iae','IAE (cm·s)'],['tv','Variação total do comando (cm³/s)'],['sat','Saturação (s)'],['fora','Fora da faixa (s)'],['clipping','Limitação física de volume (cm³)']],
 nota:'Cone ideal; sintonia analítica contínua, sem identificação online. Proteção integral por rastreamento; passo fixo de 0,5 s. Cenários adicionais são ensaios didáticos.',estudo:'https://the-celestino.github.io/cntrlbench/assuntos/adaptativo.html',notebook:'https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/adaptativo.ipynb'
 });
}
