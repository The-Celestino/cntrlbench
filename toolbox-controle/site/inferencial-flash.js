import {montarComparativo} from "./laboratorio-comparativo.js";

const P0=1.01325,M=5,V0=.45,X0=.5;
const psat=T=>[10**(4.72583-1660.652/(T-1.461)),10**(4.07827-1343.943/(T-53.773))];
function bolha(x,P){let lo=333.4,hi=373.5;const f=T=>{const [b,t]=psat(T);return x*b+(1-x)*t-P;};if(f(lo)>0||f(hi)<0)throw Error("Fora da faixa de Antoine");for(let j=0;j<35;j++){const mid=(lo+hi)/2;if(f(mid)>0)hi=mid;else lo=mid;}return (lo+hi)/2;}
const vapor=(x,P)=>x*psat(bolha(x,P))[0]/P;
function inferir(T,P){const [b,t]=psat(T);return (P-t)/(b-t);}
const Z0=X0+V0*(vapor(X0,P0)-X0),dy=(vapor(X0+.0001,P0)-vapor(X0-.0001,P0))/.0002,den=1+V0*(dy-1),tau0=M/den,K0=-(vapor(X0,P0)-X0)/den;
function simularInferencial({modo="TP",atraso=6,dp=.08,viesT=0,viesP=0,ruido=0,lambda=8,dt=.1,massa=5,periodo=3,ref=.48,tRef=90,tP=35,fimP=80,dz=.04,tZ=20,fimZ=65,duracao=120,seed0=96,vmin=.05,vmax=.85}={}){
 let x=X0,I=0,laudo=X0,seed=seed0;const hist=[],dados=[],tau=tau0*massa/M,kp=tau/(Math.abs(K0)*lambda),ki=kp/tau;
 for(let j=0;j<=Math.round(duracao/dt);j++){
  const t=j*dt,P=P0+(t>=tP&&t<fimP?dp:0),z=Z0+(t>=tZ&&t<fimZ?dz:0),r=t<tRef?X0:ref,T=bolha(x,P);hist.push(x);
  if(j%Math.round(periodo/dt)===0)laudo=hist[Math.max(0,j-Math.round(atraso/dt))];
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const Tm=T+viesT+ruido*Math.sqrt(3)*(2*seed/4294967296-1),est=modo==="lab"?laudo:inferir(Tm,modo==="TP"?P+viesP:P0),e=est-r,vraw=V0+kp*e+I,V=Math.max(vmin,Math.min(vmax,vraw));
  dados.push({t,x,est,r,P,T,V,erro:est-x});
  I+=dt*(ki*e+(V-vraw)/tau);x+=dt*(z-(1-V)*x-V*vapor(x,P))/massa;
 }
 const d=dados.slice(0,-1);
 return {dados,metricas:{IAE:dt*d.reduce((s,x)=>s+Math.abs(x.x-x.r),0),RMSE:Math.sqrt(dados.reduce((s,x)=>s+(x.est-x.x)**2,0)/dados.length),pico:Math.max(...dados.map(x=>Math.abs(x.x-x.r)))}};
}


export {simularInferencial};
export function montarInferencialFlash(el){
 return montarComparativo(el,{
 id:'inferencial',tempo:'min',casos:[['lab','Laudo atrasado'],['T','Temperatura (P fixa)'],['TP','Soft sensor T + P']],
 grupos:[['Planta e controlador',[['massa','Inventário líquido M','kmol',5,3,10,.5],['lambda','IMC λ','min',8,4,30,.5]]],
 ['Análise laboratorial',[['atraso','Atraso do laudo','min',6,0,12,1],['periodo','Período de coleta','min',3,1,12,1]]],
 ['Referência e alimentação',[['ref','Referência final','mol/mol',.48,.42,.58,.01],['tRef','Instante da referência','min',90,0,240,1],['dz','Degrau de composição da alimentação','mol/mol',.04,-.05,.05,.01],['tZ','Início da carga de composição','min',20,0,240,1],['fimZ','Fim da carga de composição','min',65,0,240,1]]],
 ['Perturbação de pressão',[['dp','Degrau de pressão','bar',.08,0,.08,.01],['tP','Início do degrau de pressão','min',35,0,240,1],['fimP','Fim do degrau de pressão','min',80,0,240,1]]],
 ['Instrumentação',[['viesT','Viés da temperatura','K',0,-.5,.5,.1],['viesP','Viés da pressão','bar',0,-.01,.01,.005],['ruido','Ruído da temperatura σ','K',0,0,.2,.05],['seed0','Semente do ruído','',96,0,2147483647,1]]],
 ['Comando e simulação',[['vmin','Vazão mínima de vapor','kmol/min',.05,.01,.4,.01],['vmax','Vazão máxima de vapor','kmol/min',.85,.5,1,.01],['duracao','Duração','min',120,30,240,1]]]],
 cenarios:[['Exemplo nominal do notebook',{}],['Sem perturbação de pressão',{dp:0}],['Laudo com atraso de 12 min',{atraso:12}],['Instrumentação com viés',{viesT:.3,viesP:.005}],['Ruído elevado',{ruido:.2}],['Limite do vapor',{vmax:.5}]],
 validar:p=>{if(p.tZ>p.fimZ||p.tP>p.fimP||p.vmin>=p.vmax)throw Error('Confira os instantes de carga e os limites de vapor.');},
 sintonia:(p,tabela)=>{if(!Number.isFinite(p.massa)||!Number.isFinite(p.lambda)||p.lambda<=0||p.massa<=0)return '';const tau=tau0*p.massa/M,kp=tau/(Math.abs(K0)*p.lambda);return '<details class="sl-experimente"><summary>Ver sintonia PI calculada</summary>'+tabela('Modelo linear no equilíbrio nominal',['Parâmetro','Valor'],[['Ganho K (mol/mol)/(kmol/min)',K0],['Constante de tempo Ti (min)',tau],['Kc (magnitude)',kp],['Ki (magnitude)',kp/tau]])+'</details>';},
 simular:(id,p)=>simularInferencial({...p,modo:id}),
 graficosCompactos: true,
 graficos: [
  ["Composição real","Composição (mol/mol)",[["x",""]],true],
  ["Composição estimada","Composição (mol/mol)",[["est",""]],true],
  ["Erro de estimação","Erro (mol/mol)",[["erro",""]]],
  ["Vazão de vapor","Vazão (kmol/min)",[["V",""]]],
  ["Temperatura","Temperatura (K)",[["T",""]]],
  ["Pressão","Pressão (bar)",[["P",""]]],
 ],
 metricas:[['IAE','IAE (mol/mol·min)'],['RMSE','RMSE de estimação (mol/mol)'],['pico','Pico de erro de rastreamento (mol/mol)']],
 nota:'Modelo reduzido de estágio de equilíbrio, não a coluna completa do artigo. Equilíbrio inicial x = 0,5; passo fixo 0,1 min. Cenários adicionais são ensaios didáticos.',estudo:'https://the-celestino.github.io/cntrlbench/assuntos/inferencial.html',notebook:'https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/inferencial.ipynb'
 });
}
