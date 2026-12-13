import {montarComparativo} from "./laboratorio-comparativo.js";

const mv=(a,x)=>a.map(r=>r.reduce((s,v,i)=>s+v*x[i],0));
const tr=a=>a[0].map((_,i)=>a.map(r=>r[i]));
const mm=(a,b)=>a.map(r=>tr(b).map(c=>r.reduce((s,v,i)=>s+v*c[i],0)));
const eye=n=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>+(i===j)));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const clip=(x,m)=>Math.max(-m,Math.min(m,x));
const scale=(a,k)=>a.map(x=>x*k), add=(a,b)=>a.map((x,i)=>x+b[i]);
function solve(a,b){a=a.map((r,i)=>[...r,b[i]]);let n=b.length;
 for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[p][i]))p=j;
 if(Math.abs(a[p][i])<1e-12)throw Error("Sistema singular");[a[i],a[p]]=[a[p],a[i]];let v=a[i][i];a[i]=a[i].map(x=>x/v);
 for(let j=0;j<n;j++)if(j!==i){let w=a[j][i];a[j]=a[j].map((x,k)=>x-w*a[i][k]);}}
 return a.map(r=>r[n]);}
function mulpoly(a,b){let c=Array(a.length+b.length-1).fill(0);a.forEach((v,i)=>b.forEach((w,j)=>c[i+j]+=v*w));return c;}
const poly=p=>p.reduce((a,x)=>mulpoly(a,[1,-x]),[1]);
export function ackermann(A,B,coef){const n=A.length, I=eye(n);let cols=[B];for(let i=1;i<n;i++)cols.push(mv(A,cols[i-1]));const W=tr(cols);let phi=I.map(r=>r.map(x=>x*coef[0]));
 for(const c of coef.slice(1)){phi=mm(A,phi).map((r,i)=>r.map((v,j)=>v+c*I[i][j]));}
 return mv(tr(phi),solve(tr(W),I[n-1]));}
function rk4(f,x,t,dt){const a=f(t,x),b=f(t+dt/2,add(x,scale(a,dt/2))),c=f(t+dt/2,add(x,scale(b,dt/2))),d=f(t+dt,add(x,scale(c,dt)));return x.map((v,i)=>v+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6);}
const A=[[0,1,0],[0,0,1],[-1,-5,-6]], B=[0,0,1], C=[1,0,0];
const AP=[[0,0,1,0],[0,0,0,1],[0,-.98,0,0],[0,21.56,0,0]],BP=[0,0,.1,-.2];
const AA=[...AP.map(r=>[...r,0]),[-1,0,0,0,0]], BA=[...BP,0], KS=ackermann(AA,BA,mulpoly([1,2,4],poly([-5,-5,-5])));
export function simularEstados(modo,{vel=1,fatorA=1.1,fatorB=1.2,limite=3,ruido=.01,referencia=1,massa=1.2,
 polos,polosObs,polosReg,estadoInicial=[1,1,1],estimativaInicial=[0,0,0],duracao,passo,frequencia=7,limitarObs=false}={}){
 let rows=[],tmax,dt,x,f,u,gain,ke;
 if(modo==="regulador"){gain=ackermann(A,B,poly(polos??[-.1,-2,-.5].map(v=>v*vel)));tmax=duracao??30;dt=passo??.01;x=[...estadoInicial];u=x=>clip(-dot(gain,x),limite);f=(_,x)=>add(scale(mv(A,x),fatorA),scale(B,fatorB*u(x)));}
 else if(modo==="observador"){gain=ackermann(A,B,poly(polosReg??[-10,-10,-10]));ke=ackermann(tr(A),C,poly(polosObs??[-vel,-vel,-vel]));tmax=duracao??2;dt=passo??.002;x=[...estadoInicial,...estimativaInicial];u=x=>limitarObs?clip(-dot(gain,x.slice(3)),limite):-dot(gain,x.slice(3));f=(t,z)=>{let p=z.slice(0,3),h=z.slice(3),v=u(z),inov=p[0]+ruido*Math.sin(2*Math.PI*frequencia*t)-h[0];return [...add(scale(mv(A,p),fatorA),scale(B,fatorB*v)),...add(add(mv(A,h),scale(B,v)),scale(ke,inov))];};}
 else {gain=KS;tmax=10;dt=.005;x=[0,0,0,0,0];let M=10*massa,ar=AP.map(r=>r.slice());ar[2][1]=-9.8/M;ar[3][1]=(M+1)*9.8/(M*.5);let br=[0,0,1/M,-1/(M*.5)];u=x=>clip(-dot(gain,x),limite);f=(_,z)=>[...add(mv(ar,z.slice(0,4)),scale(br,u(z))),referencia-z[0]];}
 const N=Math.round(tmax/dt);if(!Number.isFinite(N)||N<1||N>10000||!(dt>0))throw Error("Passo e duração inválidos; limite de 10000 passos.");for(let i=0;i<=N;i++){const t=i*dt;rows.push({t,y:x[0],aux:modo==="observador"?Math.hypot(...x.slice(0,3).map((v,k)=>v-x[k+3])):modo==="servo"?x[1]*180/Math.PI:x[1],u:u(x),estimado:modo==="observador"?x[3]:null,...(modo!=="servo"?{x2:x[1],x3:x[2],...(modo==="observador"?{hat2:x[4],hat3:x[5],medida:x[0]+ruido*Math.sin(2*Math.PI*frequencia*t)}:{})}:{})});if(i<N)x=rk4(f,x,t,dt);}
 if(rows.some(r=>Object.values(r).some(v=>typeof v==="number"&&!Number.isFinite(v))))throw Error("Simulação divergiu");
 const area=rows.slice(1).reduce((s,r,i)=>s+dt*(Math.abs(r.y-(modo==="servo"?referencia:0))+Math.abs(rows[i].y-(modo==="servo"?referencia:0)))/2,0);
 return {rows,gain,...(ke?{ke}:{}),iae:area,pico:Math.max(...rows.map(r=>Math.abs(r.u))),final:rows.at(-1).y,maxAux:Math.max(...rows.map(r=>Math.abs(r.aux)))};
}
export function mistura({capA=55,minimo=.22,maximo=.28,robusto=false}={}){
 if(minimo>maximo)return null;let lo=35,hi=Math.min(100,capA);const cs=robusto?[[.09,.37],[.09,.43],[.11,.37],[.11,.43]]:[[.1,.4]];
 for(const [a,b] of cs){const u=100*(minimo-b)/(a-b),v=100*(maximo-b)/(a-b);lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));}
 if(lo>hi+1e-10)return null;return {qa:hi,qb:100-hi,custo:.2*hi+.6*(100-hi),lo,hi};}

const fmt=x=>Number.isFinite(x)?x.toLocaleString("pt-BR",{maximumFractionDigits:4}):"—";
function grafico(series,label){
 const w=720,h=180,X=65,Y=12,H=130,W=630;let all=series.flatMap(s=>s.data),lo=Math.min(0,...all.map(p=>p[1])),hi=Math.max(0,...all.map(p=>p[1]));if(hi-lo<1e-10)hi=lo+1;
 let xmax=Math.max(...all.map(p=>p[0])),xp=x=>X+x/xmax*W,yp=y=>Y+H-(y-lo)/(hi-lo)*H;
 const grid=Array.from({length:5},(_,i)=>{let v=lo+(hi-lo)*i/4,y=yp(v);return '<path d="M'+X+' '+y+'H'+(X+W)+'" stroke="#dde5ec"/><text x="'+(X-8)+'" y="'+(y+4)+'" text-anchor="end">'+fmt(v)+'</text>';}).join("");
 const paths=series.map(s=>'<polyline fill="none" stroke="'+s.color+'" stroke-width="2" points="'+s.data.filter((_,i)=>i%Math.max(1,Math.floor(s.data.length/900))===0||i===s.data.length-1).map(p=>xp(p[0]).toFixed(2)+','+yp(p[1]).toFixed(2)).join(' ')+'"/>').join("");
 return '<div style="margin:12px 0"><strong>'+label+'</strong><svg viewBox="0 0 '+w+' '+h+'" style="width:100%;background:white;color:#334155" role="img" aria-label="'+label+'"><g fill="#334155" font-size="11" font-family="system-ui">'+grid+paths+'<text x="380" y="170" text-anchor="middle">Tempo (s)</text><text x="'+X+'" y="155">0</text><text x="'+(X+W)+'" y="155" text-anchor="end">'+fmt(xmax)+'</text></g></svg></div>';
}
function campo(nome,label,val,min,max,step){return '<label style="display:grid;gap:4px">'+label+'<input name="'+nome+'" type="number" value="'+val+'" min="'+min+'" max="'+max+'" step="'+step+'" required></label>';}
function acoesCaderno(nome, local) {
 const prefixo = local ? "notebooks/" : "../downloads/notebooks/";
 const colab = "https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/";
 return '<p><a download href="'+prefixo+nome+'.ipynb">Baixar notebook</a> · <a href="'+colab+nome+'.ipynb">Abrir no Colab</a></p>';
}

function montarProjetoEstadosLegado(el,inicial="regulador",local=false){
 if(!el)return ()=>{};
 el.innerHTML='<div class="estudo-ampliado"><h3>Regulação, estimação e rastreamento</h3><p>Escolha qual problema investigar. O regulador leva os estados ao equilíbrio, o observador reconstrói estados a partir da saída medida e o servomecanismo acompanha uma referência de posição.</p><label>Experimento <select name="modo"><option value="regulador">Regulador</option><option value="observador">Observador</option><option value="servo">Servomecanismo do pêndulo</option></select></label><form><div data-campos style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:12px 0"></div><button type="submit">Simular</button> <button type="button" data-csv>Exportar CSV</button></form><p data-erro role="status"></p><div data-out></div>'+acoesCaderno("projeto-estados",local)+'</div>';
 const sel=el.querySelector("select"),form=el.querySelector("form"),campos=el.querySelector("[data-campos]"),out=el.querySelector("[data-out]");let dados=null;sel.value=inicial;
 function ajustar(){const m=sel.value;campos.innerHTML=m==="regulador"?campo("vel","Fator dos polos",1,.5,3,.1)+campo("fatorA","Fator A",1.1,.8,1.2,.05)+campo("fatorB","Fator B",1.2,.8,1.2,.05)+campo("limite","Limite de comando",3,1,15,1):m==="observador"?campo("vel","Módulo do polo do observador",10,3,15,1)+campo("fatorA","Fator A",1.1,.8,1.2,.05)+campo("fatorB","Fator B",1.2,.8,1.2,.05)+campo("ruido","Amplitude do ruído",.01,0,.03,.005):campo("referencia","Posição de referência (m)",1,.1,1,.1)+campo("massa","Fator da massa do carro",1.2,.8,1.2,.05)+campo("limite","Limite de força (N)",30,10,50,5);executar();}
 function executar(){if(!form.reportValidity())return;const op=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,+v])),modo=sel.value;try{dados=simularEstados(modo,op);el.querySelector("[data-erro]").textContent="";}catch(e){dados=null;out.innerHTML="";el.querySelector("[data-erro]").textContent=e.message;return;}
 let d=dados.rows,series=[{color:"#127eaa",data:d.map(p=>[p.t,p.y])}];if(modo==="observador")series.push({color:"#d68b2c",data:d.map(p=>[p.t,p.estimado])});if(modo==="servo")series.push({color:"#718096",data:d.map(p=>[p.t,op.referencia])});
 out.innerHTML='<p><strong>Ganho K:</strong> '+dados.gain.map(fmt).join(" · ")+'</p><p>IAE da saída: '+fmt(dados.iae)+' · pico de comando: '+fmt(dados.pico)+' · saída final: '+fmt(dados.final)+'</p>'+grafico(series,modo==="servo"?"Posição (m) · azul: real, cinza: referência":modo==="observador"?"Saída · azul: real, laranja: estimada":"Saída x₁")+grafico([{color:"#d68b2c",data:d.map(p=>[p.t,p.aux])}],modo==="observador"?"Norma do erro de estimação":modo==="servo"?"Ângulo (°)":"Estado x₂")+grafico([{color:"#127eaa",data:d.map(p=>[p.t,p.u])}],modo==="servo"?"Força (N)":"Comando u")+(modo==="servo"&&dados.maxAux>15?"<p>Atenção: ângulo elevado; a aproximação linear pode perder validade.</p>":"");}
 sel.addEventListener("change",ajustar);form.addEventListener("submit",e=>{e.preventDefault();executar()});el.querySelector("[data-csv]").addEventListener("click",()=>{if(!dados)return;let csv="t,y,aux,u,estimado\n"+dados.rows.map(p=>[p.t,p.y,p.aux,p.u,p.estimado??""].join(",")).join("\n");let url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));let a=document.createElement("a");a.href=url;a.download=sel.value+".csv";a.click();URL.revokeObjectURL(url);});ajustar();return ()=>el.replaceChildren();
}
// A bancada de regulador e observador usa a mesma interface dos ensaios comparativos.
// A planta nominal e o método de Ackermann continuam os do caderno ENGF96.
const campoNum=(id,nome,unidade,v,min,max,step)=>[id,nome,unidade,v,min,max,step];
const polosCampos=(prefixo,vs,min,max,step)=>vs.map((v,i)=>campoNum(prefixo+(i+1),`Polo ${i+1} (real)`,"s⁻¹",v,min,max,step));
const estadosCampos=(prefixo,vs)=>vs.map((v,i)=>campoNum(prefixo+(i+1),`x${i+1} ${prefixo==='h'?'estimado':'inicial'}`,"",v,-3,3,.1));
const tripla=(p,k)=>[p[k+1],p[k+2],p[k+3]];
function coef3(a){const [x,y,z]=a;return [1,-(x[0]+y[1]+z[2]),x[0]*y[1]-x[1]*y[0]+x[0]*z[2]-x[2]*z[0]+y[1]*z[2]-y[2]*z[1],-(x[0]*(y[1]*z[2]-y[2]*z[1])-x[1]*(y[0]*z[2]-y[2]*z[0])+x[2]*(y[0]*z[1]-y[1]*z[0]))];}
const realimentacao=(a,b,k)=>a.map((r,i)=>r.map((v,j)=>v-b[i]*k[j]));
export function projetoEstadosNominal(modo,p){
 const polos=tripla(p,'p'),K=ackermann(A,B,poly(polos)),coefs=coef3(realimentacao(A,B,K));
 const erroK=Math.max(...coefs.map((v,i)=>Math.abs(v-poly(polos)[i])));
 if(modo==='regulador')return {K,polos,coefs,erroK};
 const polosObs=tripla(p,'o'),L=ackermann(tr(A),C,poly(polosObs)),coefsObs=coef3(realimentacao(A,L,C));
 return {K,L,polos,polosObs,coefs,coefsObs,erroK,erroL:Math.max(...coefsObs.map((v,i)=>Math.abs(v-poly(polosObs)[i])))};
}
export function montarProjetoEstados(el,inicial="regulador",local=false){
 if(!el)return ()=>{};
 // O seletor existente continua permitindo acesso ao servo, sem reformulá-lo nesta etapa.
 el.innerHTML=`<div class="sl-lab"><label class="sl-campo"><span class="sl-rotulo">Experimento</span><select data-modo-estados><option value="regulador">Regulador — alocação de polos</option><option value="observador">Observador de estados</option><option value="servo">Servomecanismo do pêndulo</option></select></label><div data-estados-host></div></div>`;
 const sel=el.querySelector('[data-modo-estados]'),host=el.querySelector('[data-estados-host]');sel.value=inicial;
 let desmontar=()=>{};
 function montar(){
  desmontar();host.replaceChildren();const modo=sel.value,obs=modo==='observador';
  if(modo==='servo'){desmontar=montarProjetoEstadosLegado(host,'servo',local);host.querySelector('select[name=modo]').closest('label').hidden=true;return;}
  const grupos=[['Planta real',[campoNum('fatorA','Fator da matriz A','×',1.1,.8,1.2,.05),campoNum('fatorB','Fator da matriz B','×',1.2,.8,1.2,.05)]],
    ['Polos do regulador',polosCampos('p',obs?[-10,-10,-10]:[-.1,-2,-.5],obs?-15:-6,obs?-1:-.05,.05)],
    ['Estados iniciais',estadosCampos('x',[1,1,1])]];
  if(obs)grupos.push(['Polos do observador',polosCampos('o',[-10,-10,-10],-20,-1,.1)],['Estimativa inicial',estadosCampos('h',[0,0,0])],['Medição e simulação',[campoNum('ruido','Amplitude do ruído','',.01,0,.05,.005),campoNum('frequencia','Frequência do ruído','Hz',7,0,15,.5),campoNum('duracao','Duração','s',2,.5,6,.5),['limitarObs','Limitar comando','',0,0,1,1,'checkbox'],campoNum('limite','Limite simétrico','',3,1,300,1)]]);
  else grupos.push(['Comando e simulação',[campoNum('limite','Limite simétrico','',3,1,15,1),campoNum('duracao','Duração','s',30,5,50,5)]]);
  const cenarios=obs?[
   ['Ensaio original do notebook',{}],['Planta nominal, sem ruído',{fatorA:1,fatorB:1,ruido:0}],['Observador lento',{o1:-3,o2:-3,o3:-3}],['Observador rápido',{o1:-15,o2:-15,o3:-15}],['Ruído aumentado',{ruido:.03}],['Comando limitado',{limitarObs:1,limite:3}]
  ]:[['Ensaio original do notebook',{}],['Planta nominal',{fatorA:1,fatorB:1}],['Polos mais rápidos',{p1:-.2,p2:-4,p3:-1}],['Polos mais lentos',{p1:-.05,p2:-1,p3:-.25}],['Maior desajuste',{fatorA:.8,fatorB:.8}],['Limite de comando reduzido',{limite:1}]];
  const estadoKeys=[['y','Real x₁'],['x2','Real x₂'],['x3','Real x₃']], estimKeys=[['estimado','Estimado x₁'],['hat2','Estimado x₂'],['hat3','Estimado x₃']];
  const graficos=estadoKeys.map((a,i)=>[`Estado x${i+1}`,'unid. do estado',obs?[a,estimKeys[i]]:[a]]);
  if(obs)graficos.push(['Erro de estimação','norma Euclidiana',[['aux','‖x − x̂‖']]]);
  graficos.push(['Comando','unid. de entrada',[['u','Comando']]]);
  desmontar=montarComparativo(host,{
   id:obs?'observadores':'alocacao-polos',tempo:'s',casos:[['nominal','Planta nominal'],['configurada','Planta configurada']],grupos,cenarios,
   validar:p=>{if([...tripla(p,'p'),...(obs?tripla(p,'o'):[])].some(v=>!(v<0)))throw Error('Informe polos reais negativos.');},
   sintonia:(p,tabela)=>{const z=projetoEstadosNominal(modo,p);const linha=(nome,m)=>[nome,...m];
    return '<details class="sl-experimente"><summary>Ver matrizes, ganhos e verificação dos polos</summary>'+
     tabela('Modelo nominal A, B, C e D = 0',['Linha','A₁','A₂','A₃','B'],A.map((a,i)=>[i+1,...a,B[i]]))+
     tabela('Planta configurada A real e B real',['Linha','A₁','A₂','A₃','B'],A.map((a,i)=>[i+1,...scale(a,p.fatorA),B[i]*p.fatorB]))+
     '<p>C = [1, 0, 0]; posto de controlabilidade = 3; posto de observabilidade = 3 (modelo nominal). Ganhos calculados com o modelo nominal para ensaiar o desajuste.</p>'+
     tabela('Ganhos calculados por Ackermann',['Ganho','1','2','3'],[linha('K',z.K),...(obs?[linha('L',z.L)]:[])])+
     tabela('Polos desejados (s⁻¹)',['Projeto','1','2','3'],[linha('Regulador',z.polos),...(obs?[linha('Observador',z.polosObs)]:[])])+
     tabela('Polinômios característicos nominais calculados',['Matriz','s³','s²','s','Constante'],[['A − BK',...z.coefs],...(obs?[['A − LC',...z.coefsObs]]:[])])+
     `<p>Resíduo máximo dos coeficientes: regulador ${z.erroK.toExponential(2)}${obs?', observador '+z.erroL.toExponential(2):''}. A igualdade dos polinômios confirma a alocação nominal; não garante os mesmos polos na planta desajustada.</p></details>`;},
   simular:(id,p)=>{const nominal=id==='nominal',z=simularEstados(modo,{...p,fatorA:nominal?1:p.fatorA,fatorB:nominal?1:p.fatorB,polos:tripla(p,'p'),polosReg:tripla(p,'p'),polosObs:obs?tripla(p,'o'):undefined,estadoInicial:tripla(p,'x'),estimativaInicial:obs?tripla(p,'h'):[0,0,0],limitarObs:Boolean(p.limitarObs)});
    const dados=z.rows.map(r=>obs?{t:r.t,y:r.y,x2:r.x2,x3:r.x3,estimado:r.estimado,hat2:r.hat2,hat3:r.hat3,medida:r.medida,aux:r.aux,u:r.u}:{t:r.t,y:r.y,x2:r.x2,x3:r.x3,u:r.u});
    return {dados,metricas:{iae:z.iae,pico:z.pico,final:z.final,...(obs?{erroFinal:z.rows.at(-1).aux,erroPico:z.maxAux}:{estadoFinal:Math.hypot(z.rows.at(-1).y,z.rows.at(-1).x2,z.rows.at(-1).x3)})}};},graficos,
   metricas:[['iae','IAE de x₁ (unid.·s)'],['pico','Pico absoluto do comando'],['final','x₁ final'],...(obs?[['erroFinal','Norma final do erro'],['erroPico','Pico da norma do erro']]:[['estadoFinal','Norma final dos estados']])],
   nota:(obs?'ENGF96, Parte IV. Observador de Luenberger pela dualidade de Ackermann. Mesmo comando aplicado à planta e ao estimador; ruído senoidal no sensor (igual nos dois casos). Passo RK4 de 0,002 s.':'ENGF96, Parte IV. Realimentação de estados por Ackermann, passo RK4 de 0,01 s e saturação simétrica. A comparação altera apenas os fatores de A e B. Cenários adicionais são extensões didáticas.')+(local?' <a href="https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/projeto-estados.ipynb">Abrir no Colab</a>.':' <a href="../downloads/notebooks/projeto-estados.ipynb" download>Baixar notebook</a>.'),
   estudo:'https://the-celestino.github.io/cntrlbench/assuntos/'+(obs?'observadores':'alocacao-polos')+'.html#laboratorio-estados',notebook:local?'notebooks/projeto-estados.ipynb':'https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/projeto-estados.ipynb'
  });
 }
 sel.addEventListener('change',montar);montar();return ()=>{desmontar();el.replaceChildren();};
}
export function montarOtimizacaoEstacionaria(el,local=false){
 if(!el)return ()=>{};
 el.innerHTML='<div class="estudo-ampliado"><h3>Mistura de duas correntes</h3><p>Produza 100 kg/h dentro da especificação. A corrente A custa R$ 0,20/kg e B custa R$ 0,60/kg. O ensaio robusto exige que a qualidade seja atendida mesmo nos extremos de composição das correntes.</p><form><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">'+campo("capA","Capacidade de A (kg/h)",55,35,75,1)+campo("minimo","Teor mínimo (fração mássica)",.22,.18,.27,.01)+campo("maximo","Teor máximo (fração mássica)",.28,.23,.34,.01)+'</div><p><button type="submit">Calcular mistura</button></p></form><div data-out aria-live="polite"></div>'+acoesCaderno("otimizacao-estacionaria",local)+'</div>';
 const form=el.querySelector("form"),out=el.querySelector("[data-out]");
 function executar(){
  if(!form.reportValidity())return;
  const parametros=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,Number(v)]));
  if(parametros.minimo>parametros.maximo){
   out.textContent="O teor mínimo precisa ser menor ou igual ao máximo.";
   return;
  }
  const resultados=[["Nominal",mistura(parametros)],["Robusto",mistura({...parametros,robusto:true})]];
  const linhas=resultados.map(([nome,solucao])=>{
   if(!solucao)return '<tr><th scope="row">'+nome+'</th><td colspan="4">Sem mistura viável</td></tr>';
   return '<tr><th scope="row">'+nome+'</th><td>'+fmt(solucao.lo)+' a '+fmt(solucao.hi)+'</td><td>'+fmt(solucao.qa)+'</td><td>'+fmt(solucao.qb)+'</td><td>'+fmt(solucao.custo)+'</td></tr>';
  }).join("");
  out.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>Cenário</th><th>Faixa viável de A (kg/h)</th><th>A ótima (kg/h)</th><th>B ótima (kg/h)</th><th>Custo (R$/h)</th></tr></thead><tbody>'+linhas+'</tbody></table></div><p><strong>Como ler.</strong> O custo cai à medida que a vazão de A aumenta. A solução ótima usa o maior valor dentro da faixa viável, limitada pela capacidade ou pela qualidade do produto.</p>';
 }
 form.addEventListener("submit",evento=>{evento.preventDefault();executar();});
 executar();
 return ()=>el.replaceChildren();
}
