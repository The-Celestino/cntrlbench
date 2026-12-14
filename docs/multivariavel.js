import {montarComparativo} from "./laboratorio-comparativo.js";
export function simularMultivariavel(op={}) {
  const {lambda=35,cenario="topo",amplitude=1,mismatch=false,limite=0,ruido=0,semente=17}=op;
  if(![lambda,amplitude,limite,ruido,semente].every(Number.isFinite)||lambda<20||lambda>80||!["topo","fundo","carga"].includes(cenario)||limite<0||ruido<0)throw Error("Parâmetros inválidos");
  const dt=.1,n=Math.round((op.duracao??400)/dt)+1,plant=plantaMultivariavel(op);
  const inicio=op.inicio??20, primeiro=Math.round(inicio/dt);
  
  const defs=definicoes(); 
  const kdiag=[12.775648219166717,-19.404505851001403],t=Array.from({length:n},(_,i)=>i*dt),r=t.map(v=>v>=inicio?[op.refTopo??(cenario==="topo"?amplitude:0),op.refFundo??(cenario==="fundo"?amplitude:0)]:[0,0]),d=t.map(v=>v>=inicio?(op.carga??(cenario==="carga"?.15*amplitude:0)):0);
  let seed=semente>>>0;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296;};const noise=t.map(()=>{let a=Math.sqrt(-2*Math.log(rnd())),b=2*Math.PI*rnd();return [ruido*a*Math.cos(b),ruido*a*Math.sin(b)];});
  return {t,r,d,casos:defs.map(({nome,M,kc,ti})=>{
    kc=kc.map((v,i)=>{const theta=ti[i]/(v*kdiag[i])-35;return ti[i]/(kdiag[i]*(lambda+theta));});
    const det=M[0][0]*M[1][1]-M[0][1]*M[1][0],inv=[[M[1][1]/det,-M[0][1]/det],[-M[1][0]/det,M[0][0]/det]],mul=(a,b)=>a.map(row=>row[0]*b[0]+row[1]*b[1]);
    const x=[[0,0,0],[0,0,0]],I=[0,0],y=[],u=[],sat=[0,0],iae=[0,0],pico=[0,0],tv=[0,0],a=plant.map(row=>row.map(g=>Math.exp(-dt/g[1])));
    for(let q=0;q<n;q++){
      const out=x.map(row=>row.reduce((s,v)=>s+v,0));y.push(out);const e=out.map((v,i)=>r[q][i]-v-noise[q][i]),v=e.map((v,i)=>kc[i]*v+I[i]),pedido=mul(M,v),cmd=pedido.map(v=>limite?Math.max(-limite,Math.min(limite,v)):v);u.push(cmd);
      const real=mul(inv,cmd);
      for(let i=0;i<2;i++){I[i]+=dt*(kc[i]*e[i]/ti[i]+(real[i]-v[i])/Math.max(ti[i],dt));if(q>=primeiro){const er=Math.abs(r[q][i]-out[i]);iae[i]+=er*dt*(q===primeiro||q===n-1?.5:1);pico[i]=Math.max(pico[i],er);sat[i]+=Math.abs(cmd[i]-pedido[i])>1e-10?1:0;if(q>primeiro)tv[i]+=Math.abs(cmd[i]-u[q-1][i]);}}
      for(let i=0;i<2;i++)for(let j=0;j<3;j++){const k=q-Math.round(plant[i][j][2]/dt),v=k<0?0:j===2?d[k]:u[k][j];x[i][j]=a[i][j]*x[i][j]+(1-a[i][j])*plant[i][j][0]*v;}
    }
    if(y.some(row=>row.some(v=>!Number.isFinite(v))))throw Error("Resposta não finita");
    return {nome,y,u,iae,pico,tv,sat:sat.map(v=>100*v/(Math.max(1,n-primeiro))),kc,ti};
  })};
}

function definicoes(){return [{nome:"PI descentralizado",M:[[1,0],[0,1]],kc:[.03582313171048837,-.019445694749448204],ti:[16.50517844152803,14.348875581214688]},{nome:"PI + desacoplador",M:[[2.0112491202601723,2.9733536100608386],[.6840336435616651,2.0112491202601728]],kc:[.024832097444453853,-.024161609815150465],ti:[11.295766182861348,16.484089516254308]}];}
function plantaMultivariavel(op={}){
 const plant=[[[12.8,16.7,1],[-18.9,21,3],[3.8,14.9,8.1]],[[6.6,10.9,7],[-19.4,14.4,3],[4.9,13.2,3.4]]];
 for(let i=0;i<2;i++)for(let j=0;j<3;j++){const id=`${i+1}${j+1}`;for(const [k,n] of ['k','tau','theta'].entries())plant[i][j][k]=op[n+id]??plant[i][j][k];if(op.mismatch&&i!==j&&j<2){plant[i][j][0]*=op.fatorCruzado??1.2;plant[i][j][2]+=op.atrasoCruzado??2;}}
 return plant;
}
export function rgaMultivariavel(op={}){
 const g=plantaMultivariavel(op),a=g[0][0][0],b=g[0][1][0],c=g[1][0][0],d=g[1][1][0],det=a*d-b*c;
 if(Math.abs(det)<1e-9)throw Error('Matriz de ganho estacionário singular; RGA indefinida.');
 return [[a*d/det,-b*c/det],[-b*c/det,a*d/det]];
}
export function montarMultivariavel(el){
 if(!el)return ()=>{};
 const canais=plantaMultivariavel();const grupo=(i,j,nome)=>[nome,[['k'+(i+1)+(j+1),'Ganho K','p.p./(lb/min)',canais[i][j][0],-50,50,.1],['tau'+(i+1)+(j+1),'Constante de tempo τ','min',canais[i][j][1],1,80,.1],['theta'+(i+1)+(j+1),'Tempo morto θ','min',canais[i][j][2],0,30,.1]]];
 const base=[grupo(0,0,'G11 · refluxo → topo'),grupo(0,1,'G12 · vapor → topo'),grupo(1,0,'G21 · refluxo → fundo'),grupo(1,1,'G22 · vapor → fundo'),grupo(0,2,'Carga → topo'),grupo(1,2,'Carga → fundo')];
 const opts=p=>({...p,mismatch:Boolean(p.mismatch)});let ultimo=null,resultado=null;
 const paginaEstudo=el.hasAttribute('data-laboratorio-multivariavel');
 const host=document.createElement('div');el.append(host);
 const desmontar=montarComparativo(host,{
 id:'multivariavel',lateral:true,tempo:'min',casos:[['pi','PI descentralizado'],['desacoplado','PI + desacoplador']],
 grupos:[...base,['Sintonia e desajuste',[['lambda','IMC λ','min',35,20,80,1],['mismatch','Aplicar desajuste cruzado','',0,0,1,1,'checkbox'],['fatorCruzado','Fator de ganho cruzado','×',1.2,.5,1.5,.05],['atrasoCruzado','Atraso adicional cruzado','min',2,0,10,.5]]],['Referências e carga',[['refTopo','Referência topo','p.p.',1,-5,5,.1],['refFundo','Referência fundo','p.p.',0,-5,5,.1],['carga','Degrau de alimentação','lb/min',0,-.75,.75,.05],['inicio','Instante do degrau','min',20,0,600,1]]],['Comando e simulação',[['limite','Limite simétrico (0 = livre)','lb/min',0,0,2,.01],['ruido','Ruído σ','p.p.',0,0,.05,.005],['semente','Semente','',17,0,2147483647,1],['duracao','Duração','min',400,60,600,10]]]],
 cenarios:[['Referência topo — notebook',{}],['Referência fundo — notebook',{refTopo:0,refFundo:1}],['Carga alimentação — notebook',{refTopo:0,carga:.15}],['Desajuste cruzado',{mismatch:1}],['Saturação ±0,12 lb/min',{limite:.12}],['Ruído de medição',{ruido:.03}]],
 validar:p=>{if(p.inicio>=p.duracao)throw Error('O degrau precisa ocorrer antes do fim do ensaio.');rgaMultivariavel(opts(p));},
 sintonia:(p,tabela)=>{const R=rgaMultivariavel(opts(p)),defs=definicoes(),kdiag=[12.775648219166717,-19.404505851001403];return '<details class="sl-experimente"><summary>Ver RGA, desacoplador nominal e sintonia</summary>'+tabela('RGA da planta configurada',['Saída / entrada','Refluxo','Vapor'],[['Topo',...R[0]],['Fundo',...R[1]]])+tabela('Desacoplador estático nominal do notebook',['Linha','Coluna 1','Coluna 2'],defs[1].M.map((x,i)=>[i+1,...x]))+tabela('Sintonia IMC dos modelos identificados nominais',['Caso','Kc topo','Ti topo (min)','Kc fundo','Ti fundo (min)'],defs.map(z=>{const k=z.kc.map((v,i)=>z.ti[i]/(kdiag[i]*(p.lambda+z.ti[i]/(v*kdiag[i])-35)));return [z.nome,k[0],z.ti[0],k[1],z.ti[1]];}))+'<p>A RGA acompanha a planta editada; o desacoplador e os modelos de sintonia permanecem os nominais identificados no notebook, para testar robustez. λ recalcula Kc.</p></details>';},
 simular:(id,p)=>{if(ultimo!==p){resultado=simularMultivariavel(opts(p));ultimo=p;}const z=resultado.casos[id==='pi'?0:1];return {dados:resultado.t.map((t,i)=>({t,topo:z.y[i][0],fundo:z.y[i][1],refluxo:z.u[i][0],vapor:z.u[i][1],rTopo:resultado.r[i][0],rFundo:resultado.r[i][1],carga:resultado.d[i]})),metricas:{iaeTopo:z.iae[0],iaeFundo:z.iae[1],picoTopo:z.pico[0],picoFundo:z.pico[1],tvR:z.tv[0],tvS:z.tv[1],satR:z.sat[0],satS:z.sat[1]}};},
 graficos:[['Composição do topo','p.p.',[['topo','']],[['rTopo','Referência topo']]],['Composição do fundo','p.p.',[['fundo','']],[['rFundo','Referência fundo']]],['Refluxo','lb/min',[['refluxo','']]],['Vapor','lb/min',[['vapor','']]],['Alimentação','lb/min',[],[['carga','Perturbação']]]],
 metricas:[['iaeTopo','IAE topo (p.p.·min)'],['iaeFundo','IAE fundo (p.p.·min)'],['picoTopo','Pico do erro topo (p.p.)'],['picoFundo','Pico do erro fundo (p.p.)'],['tvR','Variação total refluxo (lb/min)'],['tvS','Variação total vapor (lb/min)'],['satR','Saturação refluxo (%)'],['satS','Saturação vapor (%)']],
 nota:'Coluna de Wood e Berry (1973), variáveis em desvio. Passo fixo de 0,1 min. Toolbox e notebook usam a mesma sequência de ruído de medição para uma dada semente. <a href="https://doi.org/10.1016/0009-2509(73)80025-9">Artigo original (DOI)</a>.',estudo:'https://the-celestino.github.io/cntrlbench/assuntos/multivariavel.html',notebook:'https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/multivariavel.ipynb'
 });
 if (!paginaEstudo) {
  const figura=document.createElement('figure');
  figura.className='sl-figura';
  const img=document.createElement('img');
  img.src=new URL("./multivariavel-fig-a1-original.webp",import.meta.url).href;
  img.alt='Figura A.1: diagrama original da coluna piloto de destilação';
  img.style.cssText='display:block;width:100%;max-width:789px;height:auto;margin:auto';
  const legenda=document.createElement('figcaption');
  legenda.textContent='Figura A.1 — Wood e Berry (1973), p. 1715.';
  figura.append(img,legenda);
  host.querySelector('.sl-resultados').prepend(figura);
 }
 return ()=>{desmontar();el.replaceChildren();};
}
