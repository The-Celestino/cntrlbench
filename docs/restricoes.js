import {montarComparativo} from "./laboratorio-comparativo.js";

const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
function simularRestricoes({modo="tracking",piso=.30,lambda=.6,fator=1,vies=0,ruido=0,dt=.05,tau=.8,raio=.1,hmax=.9,h0=.55,q0=4,qmax=7.3,lambdaGuard=4,tt=.8,entrada0=4,entradaCarga=3.95,tCarga=20,fimCarga=65,r1=4.15,r2=3.8,t1=10,t2=80,duracao=120,semente=96}={}){
 const A=1000*Math.PI*raio**2,kp=tau/lambda,ki=1/lambda;
 let h=h0,q=q0,I=q0,seed=semente>>>0;const dados=[];
 for(let j=0;j<=Math.round(duracao/dt);j++){
  const t=j*dt,entrada=t>=tCarga&&t<fimCarga?entradaCarga:entrada0,r=t<t1?q0:t<t2?r1:r2;
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const hm=h+vies+ruido*Math.sqrt(3)*(2*seed/4294967296-1);
  const teto=clip(entrada+A*(hm-piso)/lambdaGuard,0,qmax),e=r-q,v=kp*e+I,u=clip(v,0,modo==="livre"?qmax:teto);
  dados.push({t,h,q,r,entrada,teto,v,u,piso,ativo:modo!=="livre"&&v>teto+1e-6?1:0});
  I+=dt*(ki*e+(modo==="tracking"?(u-v)/tt:0));
  const qn=q+(fator*u-q)*(1-Math.exp(-dt/tau));
  h+=dt*(entrada-(q+qn)/2)/A;q=qn;
  if(h<0||h>hmax)break;
 }
 const d=dados.slice(0,-1);
 return {dados,metricas:{hmin:Math.min(...dados.map(x=>x.h)),violacao:dt*d.reduce((s,x)=>s+Math.max(0,piso-x.h),0),iae:dt*d.reduce((s,x)=>s+Math.abs(x.r-x.q),0),retomada:dt*d.filter(x=>x.t>=t2).reduce((s,x)=>s+Math.abs(x.r-x.q),0),limite:dt*d.filter(x=>modo!=="livre"&&x.v>x.teto+1e-6).length,completo:dados.length===Math.round(duracao/dt)+1}};
}


export {simularRestricoes};
export function montarRestricoes(el){
 return montarComparativo(el,{
 id:'restricoes',lateral:true,abaInicial:'0',tempo:'min',casos:[['livre','PI sem proteção'],['override','Override sem tracking'],['tracking','Override + tracking']],
 grupos:[['Planta simulada',[['raio','Raio do tanque','m',.1,.05,.2,.005],['hmax','Altura máxima','m',.9,.6,1.5,.05],['tau','Constante de tempo da válvula','min',.8,.2,3,.05],['fator','Ganho real da válvula','×',1,.9,1.1,.01]]],['Ponto de operação',[['h0','Nível inicial','m',.55,.1,.9,.01],['q0','Retirada inicial','L/min',4,0,7.3,.05],['entrada0','Alimentação nominal','L/min',4,0,7.3,.05]]],['PI e restrição',[['lambda','IMC λ','min',.6,.3,1.5,.05],['piso','Piso de nível','m',.3,.15,.6,.01],['lambdaGuard','Horizonte de proteção Tg','min',4,.5,10,.5],['tt','Tempo de tracking Tt','min',.8,.1,4,.1]]],['Referências',[['r1','Retirada desejada 1','L/min',4.15,0,7.3,.05],['t1','Instante da referência 1','min',10,0,240,.5],['r2','Retirada desejada 2','L/min',3.8,0,7.3,.05],['t2','Instante da referência 2','min',80,0,240,.5]]],['Carga e instrumentação',[['entradaCarga','Alimentação durante carga','L/min',3.95,0,7.3,.05],['tCarga','Início da carga','min',20,0,240,.5],['fimCarga','Fim da carga','min',65,0,240,.5],['vies','Viés do LT','m',0,-.03,.03,.005],['ruido','Ruído σ','m',0,0,.02,.005],['semente','Semente','',96,0,2147483647,1]]],['Comando e simulação',[['qmax','Comando máximo','L/min',7.3,1,10,.1],['duracao','Duração','min',120,30,240,5]]]],
 cenarios:[['Tracking mais rápido · Tt = 0,4 min',{tt:.4}],['Exemplo nominal do notebook',{}],['Viés positivo do transmissor',{vies:.025}],['Ruído de medição',{ruido:.015}],['Desajuste da válvula',{fator:1.1}],['Redução da alimentação',{entradaCarga:3.5}],['Tracking mais lento',{tt:2}]],
 validar:p=>{if(p.h0>p.hmax||p.piso>=p.hmax||p.t1>p.t2||p.tCarga>p.fimCarga||p.q0>p.qmax)throw Error('Confira nível inicial, piso, limite de comando e ordem dos instantes.');},
 sintonia:(p,tabela)=>{if(!(p.lambda>0&&p.tau>0))return '';return '<details class="sl-experimente"><summary>Ver sintonia PI-IMC e proteção calculadas</summary>'+tabela('Parâmetros',['Kc','Ti (min)','Ki','Tg (min)','Tt (min)'],[[p.tau/p.lambda,p.tau,1/p.lambda,p.lambdaGuard,p.tt]])+'</details>';},
 simular:(id,p)=>{const r=simularRestricoes({...p,modo:id});return {...r,interrompido:!r.metricas.completo,metricas:{...r.metricas,completo:Number(r.metricas.completo)}};},
 graficosCompactos: true,
 graficos: [
  ["Nível do tanque","Nível (m)",[["h",""]],[["piso","Piso de nível"]]],
  ["Retirada efetiva","Vazão (L/min)",[["q",""]],[["r","Retirada desejada"]]],
  ["Alimentação ao tanque","Vazão (L/min)",[],[["entrada","Alimentação"]]],
  ["Comando do PI sem proteção","Comando (L/min)",[["u","Aplicado"],["v","Pedido PI"]],[],{"caso":"livre","escala":"comando","limite":{"nome":"Máximo do atuador","campo":"qmax"},"nota":"A faixa sombreada está acima do limite físico do atuador."}],
  ["Comando com override","Comando (L/min)",[["u","Aplicado"],["v","Pedido PI"]],[],{"caso":"override","escala":"comando","limite":{"nome":"Teto calculado de retirada","chave":"teto"},"nota":"A faixa sombreada marca a retirada acima do teto calculado para proteger o nível."}],
  ["Comando com override e tracking","Comando (L/min)",[["u","Aplicado"],["v","Pedido PI"]],[],{"caso":"tracking","escala":"comando","limite":{"nome":"Teto calculado de retirada","chave":"teto"},"nota":"O tracking ajusta a integral quando o comando aplicado se afasta do pedido do PI. No cenário inicial, Tt de 0,4 min reduz o erro na retomada."}],
  ["Atuação da proteção","Estado da proteção",[["ativo",""]],[],{"binario":true,"nota":"0 = inativa. 1 = pedido do PI acima do teto do override."}],
 ],
 metricas:[['hmin','Nível mínimo (m)'],['violacao','Violação do piso (m·min)'],['iae','IAE (L)'],['retomada','IAE na retomada (L)'],['limite','Restrição ativa (min)'],['completo','Ensaio completo (1 = sim)']],
 nota:'Modelo didático de Gnoatto et al. (2016); a proteção não substitui intertravamentos independentes. Passo fixo de 0,05 min. O ensaio é interrompido ao ultrapassar os limites físicos. Cenários adicionais são extensões didáticas.',estudo:'https://the-celestino.github.io/cntrlbench/assuntos/override.html',notebook:'https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/override.ipynb'
 });
}
