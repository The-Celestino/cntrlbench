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
const AA=[...AP.map(r=>[...r,0]),[-1,0,0,0,0]], BA=[...BP,0];
export function ganhoServo(v=1){return ackermann(AA,BA,mulpoly([1,2*v,4*v*v],poly([-5*v,-5*v,-5*v])));}
export function simularEstados(modo,{vel=1,fatorA=1.1,fatorB=1.2,limite=3,ruido=.01,referencia=1,massa=1.2,
 polos,polosObs,polosReg,estadoInicial=[1,1,1],estimativaInicial=[0,0,0],duracao,passo,frequencia=7,limitarObs=false,posInicial=0,angInicial=0,velInicial=0,velAngInicial=0,instante=0,refInicial=0,forcaCarga=0,tempoCarga=5,velServo=1,massaPendulo=1,comprimento=.5,pararForaLinear=false}={}){
 let rows=[],tmax,dt,x,f,u,gain,ke;
 if(modo==="regulador"){gain=ackermann(A,B,poly(polos??[-.1,-2,-.5].map(v=>v*vel)));tmax=duracao??30;dt=passo??.01;x=[...estadoInicial];u=x=>clip(-dot(gain,x),limite);f=(_,x)=>add(scale(mv(A,x),fatorA),scale(B,fatorB*u(x)));}
 else if(modo==="observador"){gain=ackermann(A,B,poly(polosReg??[-10,-10,-10]));ke=ackermann(tr(A),C,poly(polosObs??[-vel,-vel,-vel]));tmax=duracao??2;dt=passo??.002;x=[...estadoInicial,...estimativaInicial];u=x=>limitarObs?clip(-dot(gain,x.slice(3)),limite):-dot(gain,x.slice(3));f=(t,z)=>{let p=z.slice(0,3),h=z.slice(3),v=u(z),inov=p[0]+ruido*Math.sin(2*Math.PI*frequencia*t)-h[0];return [...add(scale(mv(A,p),fatorA),scale(B,fatorB*v)),...add(add(mv(A,h),scale(B,v)),scale(ke,inov))];};}
 else {gain=ganhoServo(velServo);tmax=duracao??10;dt=passo??.005;x=[posInicial,angInicial*Math.PI/180,velInicial,velAngInicial*Math.PI/180,0];let M=10*massa,ar=AP.map(r=>r.slice());ar[2][1]=-massaPendulo*9.8/M;ar[3][1]=(M+massaPendulo)*9.8/(M*comprimento);let br=[0,0,1/M,-1/(M*comprimento)];u=x=>clip(-dot(gain,x),limite);f=(t,z)=>[...add(mv(ar,z.slice(0,4)),scale(br,u(z)+(t>=tempoCarga?forcaCarga:0))),(t>=instante?referencia:refInicial)-z[0]];}
 const N=Math.round(tmax/dt);if(!Number.isFinite(N)||N<1||N>10000||!(dt>0))throw Error("Passo e duração inválidos; limite de 10000 passos.");for(let i=0;i<=N;i++){const t=i*dt;rows.push({t,y:x[0],aux:modo==="observador"?Math.hypot(...x.slice(0,3).map((v,k)=>v-x[k+3])):modo==="servo"?x[1]*180/Math.PI:x[1],u:u(x),estimado:modo==="observador"?x[3]:null,...(modo!=="servo"?{x2:x[1],x3:x[2],...(modo==="observador"?{hat2:x[4],hat3:x[5],medida:x[0]+ruido*Math.sin(2*Math.PI*frequencia*t)}:{}) }:{r:t>=instante?referencia:refInicial,erro:(t>=instante?referencia:refInicial)-x[0],integral:x[4],velocidade:x[2],velAngular:x[3]*180/Math.PI})});if(modo==="servo"&&pararForaLinear&&Math.abs(x[1])*180/Math.PI>=30)break;if(i<N)x=rk4(f,x,t,dt);}
 if(rows.some(r=>Object.values(r).some(v=>typeof v==="number"&&!Number.isFinite(v))))throw Error("Simulação divergiu");
 const area=rows.slice(1).reduce((s,r,i)=>s+dt*(Math.abs(r.y-(modo==="servo"?r.r:0))+Math.abs(rows[i].y-(modo==="servo"?rows[i].r:0)))/2,0);
 return {rows,gain,...(ke?{ke}:{}),iae:area,pico:Math.max(...rows.map(r=>Math.abs(r.u))),final:rows.at(-1).y,maxAux:Math.max(...rows.map(r=>Math.abs(r.aux)))};
}
// Eliminação do balanço qB=F-qA, conforme o notebook; extremos da caixa de incerteza.
export function mistura({capA=55,capB=65,minimo=.22,maximo=.28,robusto=false,F=100,a=.1,b=.4,da=.01,db=.03,cA=.2,cB=.6}={}){
 if(![capA,capB,minimo,maximo,F,a,b,da,db,cA,cB].every(Number.isFinite)||F<=0||capA<0||capB<0||cA<0||cB<0||minimo<0||maximo>1||minimo>maximo||a<0||a>1||b<0||b>1||da<0||db<0||(robusto&&(a-da<0||a+da>1||b-db<0||b+db>1)))return null;
 let lo=Math.max(0,F-capB),hi=Math.min(F,capA);const cs=robusto?[a-da,a+da].flatMap(x=>[b-db,b+db].map(y=>[x,y])):[[a,b]];
 for(const [x,y] of cs){if(Math.abs(x-y)<1e-14){if(y<minimo-1e-12||y>maximo+1e-12)return null;continue;}const u=F*(minimo-y)/(x-y),v=F*(maximo-y)/(x-y);lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));}
 if(lo>hi+1e-10)return null;lo=Math.min(lo,hi);const qa=cA<=cB?hi:lo,qb=F-qa;return {qa,qb,custo:cA*qa+cB*qb,lo,hi};}

const fmt=x=>Number.isFinite(x)?x.toLocaleString("pt-BR",{maximumFractionDigits:4}):"—";
function acoesCaderno(nome, local) {
 const prefixo = local ? "notebooks/" : "../downloads/notebooks/";
 const colab = "https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/";
 return '<p><a download href="'+prefixo+nome+'.ipynb">Baixar notebook</a> · <a href="'+colab+nome+'.ipynb">Abrir no Colab</a></p>';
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
 // Os três experimentos usam o painel comparativo, com cálculos específicos de cada modo.
 el.innerHTML=`<div class="sl-lab"><label class="sl-campo"><span class="sl-rotulo">Experimento</span><select data-modo-estados><option value="regulador">Regulador — alocação de polos</option><option value="observador">Observador de estados</option><option value="servo">Servomecanismo do pêndulo</option></select></label><div data-estados-host></div></div>`;
 const sel=el.querySelector('[data-modo-estados]'),host=el.querySelector('[data-estados-host]');sel.value=inicial;
 const seletor=sel.closest('label');
 let desmontar=()=>{};
 function montar(){
  desmontar();host.replaceChildren();const modo=sel.value,obs=modo==='observador';
  if(modo==='servo'){desmontar=montarServo(host,local,seletor);return;}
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
   id:obs?'observadores':'alocacao-polos',lateral:true,seletor,tempo:'s',casos:[['nominal','Planta nominal'],['configurada','Planta configurada']],grupos,cenarios,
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
 sel.addEventListener('change',()=>{montar();sel.focus({preventScroll:true});});montar();
 return ()=>{desmontar();el.replaceChildren();};
}
// O ganho permanece baseado no modelo nominal; variações físicas testam robustez.
function montarServo(el,local,seletor){
 const grupos=[['Planta real',[campoNum('massa','Fator da massa do carro','×',1.2,.8,1.2,.05),campoNum('massaPendulo','Massa do pêndulo','kg',1,.8,1.2,.05),campoNum('comprimento','Comprimento até o centro de massa','m',.5,.4,.6,.05)]],
 ['Projeto do servo',[campoNum('velServo','Fator dos polos nominais','×',1,.5,1.5,.1)]],
 ['Referência',[campoNum('refInicial','Referência inicial','m',0,-1,1,.1),campoNum('referencia','Posição desejada','m',1,-1,1,.1),campoNum('instante','Instante do degrau','s',0,0,5,.5)]],
 ['Condições iniciais',[campoNum('posInicial','Posição','m',0,-.5,.5,.05),campoNum('angInicial','Ângulo','°',0,-5,5,.5),campoNum('velInicial','Velocidade do carro','m/s',0,-.5,.5,.05),campoNum('velAngInicial','Velocidade angular','°/s',0,-5,5,.5)]],
 ['Perturbação',[campoNum('forcaCarga','Força externa','N',0,-3,3,.5),campoNum('tempoCarga','Instante da carga','s',5,0,10,.5)]],
 ['Comando e simulação',[campoNum('limite','Limite simétrico de força','N',30,10,50,5),campoNum('duracao','Duração','s',10,5,20,1)]]];
 return montarComparativo(el,{id:'servomecanismo',lateral:true,seletor,tempo:'s',grupos,casos:[['nominal','Planta nominal'],['configurada','Planta configurada']],cenarios:[['Ensaio original do notebook',{}],['Planta nominal',{massa:1}],['Massa reduzida',{massa:.8}],['Comando limitado',{limite:15}],['Ângulo inicial',{angInicial:1}],['Carga externa',{forcaCarga:1}]],
 validar:p=>{if(p.instante>=p.duracao)throw Error('O degrau precisa ocorrer antes do fim do ensaio.');},
 sintonia:(p,tabela)=>{const K=ganhoServo(p.velServo);return '<details class="sl-experimente"><summary>Ver modelo nominal e ganho do servo</summary>'+tabela('Modelo nominal aumentado (p, θ, velocidades, integral)',['Linha','A₁','A₂','A₃','A₄','A₅','B'],AA.map((r,i)=>[i+1,...r,BA[i]]))+tabela('Realimentação aumentada por Ackermann',['Ganho','K₁','K₂','K₃','K₄','Kᵢ'],[['K',...K]])+`<p>Polos desejados: par complexo −${fmt(p.velServo)} ± j${fmt(Math.sqrt(3)*p.velServo)} e três polos em −${fmt(5*p.velServo)} s⁻¹. A ação integral acumula r − p. Ganhos calculados no modelo nominal (M=10 kg, m=1 kg, l=0,5 m). O modelo é linearizado e a saturação não possui anti-windup no ensaio original.</p></details>`;},
 simular:(id,p)=>{const z=simularEstados('servo',{...p,pararForaLinear:true,...(id==='nominal'?{massa:1,massaPendulo:1,comprimento:.5}:{})});return {interrompido:z.rows.at(-1).t<p.duracao-1e-8,dados:z.rows.map(({t,y,aux,u,r,erro,integral})=>({t,y,aux,u,r,erro,integral})),metricas:{iae:z.iae,final:z.final,erroFinal:z.rows.at(-1).erro,pico:z.pico,angulo:z.maxAux,tempoSaturado:z.rows.slice(0,-1).filter(r=>Math.abs(r.u)>=p.limite-1e-9).length*.005,foraLinear:Number(z.maxAux>15),tempoFinal:z.rows.at(-1).t}};},
 graficos:[['Posição','m',[['y','Posição']],true],['Ângulo','°',[['aux','Ângulo']]],['Força','N',[['u','Comando']]],['Erro de rastreamento','m',[['erro','Erro']]],['Ação integral','m·s',[['integral','Integral do erro']]]],
 metricas:[['iae','IAE (m·s)'],['final','Posição final (m)'],['erroFinal','Erro final (m)'],['pico','Pico absoluto da força (N)'],['angulo','Pico absoluto do ângulo (°)'],['tempoSaturado','Tempo em saturação (s)'],['foraLinear','Ângulo acima de 15° (1 = sim)'],['tempoFinal','Tempo calculado (s)']],
 nota:'ENGF96, Parte IV. Modelo linearizado do pêndulo invertido, RK4 com passo de 0,005 s. Ângulos elevados (acima de 15°) indicam que a aproximação linear pode perder validade; o ensaio não representa a dinâmica não linear completa. Por critério didático, a simulação é interrompida ao atingir |θ| ≥ 30°; indicadores de ensaios interrompidos correspondem apenas ao intervalo calculado e não devem ser comparados diretamente com ensaios completos. Cenários adicionais são extensões didáticas.',estudo:'https://the-celestino.github.io/cntrlbench/assuntos/servomecanismo.html#laboratorio-estados',notebook:local?'notebooks/projeto-estados.ipynb':'https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/projeto-estados.ipynb'});
}

// Laboratório estacionário: não há eixo de tempo nem reprodução artificial.
export function montarOtimizacaoEstacionaria(el,local=false){
 if(!el)return ()=>{};
 const grupos=[['Produção e capacidades',[campoNum('F','Produção total','kg/h',100,10,200,1),campoNum('capA','Capacidade de A','kg/h',55,0,200,1),campoNum('capB','Capacidade de B','kg/h',65,0,200,1)]],['Composição nominal',[campoNum('a','Teor de A','fração',.1,0,1,.01),campoNum('b','Teor de B','fração',.4,0,1,.01)]],['Incerteza de composição',[campoNum('da','Variação ± A','fração',.01,0,.5,.01),campoNum('db','Variação ± B','fração',.03,0,.5,.01)]],['Especificação do produto',[campoNum('minimo','Teor mínimo','fração',.22,0,1,.01),campoNum('maximo','Teor máximo','fração',.28,0,1,.01)]],['Custos unitários',[campoNum('cA','Custo de A','R$/kg',.2,0,10,.01),campoNum('cB','Custo de B','R$/kg',.6,0,10,.01)]]];
 const campos=grupos.flatMap(g=>g[1]),padrao=Object.fromEntries(campos.map(f=>[f[0],f[3]])),cenarios=[['Exemplo original do notebook',{}],['Capacidade de A ampliada',{capA:60}],['Capacidade de A insuficiente',{capA:39}],['Nominal viável, robusto inviável',{capA:46}],['Sem incerteza',{da:0,db:0}],['Corrente B mais barata',{cA:.6,cB:.2}]];
 const cases=[['nominal','Nominal','#17688c'],['robusto','Robusto (4 vértices)','#965718']];
 const inputs=fs=>fs.map(([k,l,u,v,min,max,step])=>`<label class="sl-campo"><span class="sl-rotulo"><span>${l}</span><span class="sl-unidade">${u}</span></span><input type="number" name="${k}" value="${v}" min="${min}" max="${max}" step="${step}" required></label>`).join('');
 el.innerHTML=`<div class="sl-lab cb-lateral"><form class="sl-controles"><h3>Parâmetros do ensaio</h3><label class="sl-campo"><span class="sl-rotulo">Ponto de partida</span><select data-cenario>${cenarios.map((c,i)=>`<option value="${i}">${c[0]}</option>`).join('')}</select></label><div class="sl-grupos">${grupos.map(([nome,fs])=>`<fieldset class="sl-grupo"><legend>${nome}</legend>${inputs(fs)}</fieldset>`).join('')}</div><div class="sl-barra"><label class="sl-campo"><span class="sl-rotulo">Casos</span><select data-casos><option value="todos">Nominal, Robusto</option>${cases.map(([id,n])=>`<option value="${id}">${n}</option>`).join('')}</select></label><div class="sl-acoes"><button class="sl-botao" type="submit">Calcular mistura</button><button class="sl-botao sl-neutro" type="button" data-reset>Restaurar exemplo</button><button class="sl-botao sl-neutro" type="button" data-csv>Baixar CSV</button><button class="sl-botao sl-neutro" type="button" data-json>Baixar JSON</button></div></div><p class="sl-aviso" data-aviso role="status" hidden></p></form><div class="sl-resultados"><p class="sl-estado" data-estado role="status"></p><div data-out></div><p class="sl-origem">ENGF96. Otimização por interseção de intervalos, conforme o notebook. Não há dinâmica temporal neste problema.</p>${acoesCaderno('otimizacao-estacionaria',local)}</div></div>`;
 const $=s=>el.querySelector(s),form=$('form'),out=$('[data-out]');let resultado=null;
 function baixar(nome,conteudo,tipo){const url=URL.createObjectURL(new Blob([conteudo],{type:tipo})),link=document.createElement('a');link.href=url;link.download=nome;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function limpar(){resultado=null;out.replaceChildren();$('[data-csv]').disabled=$('[data-json]').disabled=true;$('[data-estado]').textContent='Parâmetros alterados. Calcule a mistura para atualizar os resultados.';}
 function preset(){const p={...padrao,...cenarios[Number($('[data-cenario]').value)][1]};for(const [k,v] of Object.entries(p))form.elements[k].value=v;$('[data-casos]').value='todos';executar();}
 function desenhar(p,rs){
 const solucoes=rs.flatMap(r=>r.solucao?[r.solucao]:[]),X=78,W=615;
 const lo=solucoes.length?Math.max(0,Math.min(...solucoes.map(z=>z.lo))-p.F*.05):0;
 const hi=solucoes.length?Math.min(p.F,Math.max(...solucoes.map(z=>z.hi))+p.F*.05):p.F;
 const x=v=>X+W*(v-lo)/(hi-lo),ticks=Array.from({length:6},(_,i)=>lo+(hi-lo)*i/5);
 const custo=v=>p.cA*v+p.cB*(p.F-v),cmin=Math.min(custo(lo),custo(hi)),cmax=Math.max(custo(lo),custo(hi));
 const margem=(cmax-cmin)*.08||Math.max(1,Math.abs(cmax)*.04);
 const y=v=>180-130*(v-cmin+margem)/(cmax-cmin+2*margem);
 const faixa=rs.map((r,i)=>{const yy=55+i*65;return `<text x="${X}" y="${yy-17}" fill="#334155">${r.nome}${r.solucao?' — faixa viável; ponto = ótimo':' — sem mistura viável'}</text>${r.solucao?`<line x1="${x(r.solucao.lo)}" x2="${x(r.solucao.hi)}" y1="${yy}" y2="${yy}" stroke="${r.cor}" stroke-width="12"/><circle cx="${x(r.solucao.qa)}" cy="${yy}" r="7" fill="${r.cor}" stroke="#fff" stroke-width="2"><title>${r.nome}: ${fmt(r.solucao.qa)} kg/h, R$ ${fmt(r.solucao.custo)}/h</title></circle><text x="${x(r.solucao.qa)}" y="${yy+20}" text-anchor="middle" fill="${r.cor}">${fmt(r.solucao.qa)}</text>`:''}`;}).join('');
 const eixo=ticks.map(v=>`<text x="${x(v)}" y="212" text-anchor="middle" fill="#334155">${fmt(v)}</text>`).join('');
 return `<figure class="sl-figura"><h4>Região viável e solução ótima</h4><div class="sl-grafico"><svg viewBox="0 0 730 240" role="img" aria-label="Intervalos viáveis de vazão A e pontos ótimos"><g font-size="13">${faixa}<path d="M${X} 195H${X+W}" stroke="#52616e"/>${eixo}<text x="385" y="234" text-anchor="middle" fill="#334155">Vazão de A (kg/h)</text></g></svg></div><figcaption>A região é unidimensional porque qB = F − qA. O ponto marca a mistura de menor custo. Os dois gráficos usam a mesma faixa de vazões.</figcaption></figure><figure class="sl-figura"><h4>Custo de operação por vazão de A</h4><div class="sl-grafico"><svg viewBox="0 0 730 240" role="img" aria-label="Custo linear e soluções ótimas"><g font-size="13" fill="#334155">${Array.from({length:5},(_,i)=>{const v=cmin-margem+(cmax-cmin+2*margem)*i/4;return `<path d="M${X} ${y(v)}H${X+W}" stroke="#dde5ec"/><text x="${X-8}" y="${y(v)+4}" text-anchor="end">${fmt(v)}</text>`;}).join('')}<path d="M${X} 50V180H${X+W}" fill="none" stroke="#52616e"/><path d="M${X} ${y(custo(lo))}L${X+W} ${y(custo(hi))}" stroke="#52616e" stroke-width="2" fill="none"/>${rs.filter(r=>r.solucao).map(r=>`${r.id==='nominal'?`<circle cx="${x(r.solucao.qa)}" cy="${y(r.solucao.custo)}" r="7" fill="none" stroke="${r.cor}" stroke-width="2"/>`:`<rect x="${x(r.solucao.qa)-4}" y="${y(r.solucao.custo)-4}" width="8" height="8" fill="${r.cor}"/>`}`).join('')}${eixo}<text x="${X}" y="25">Custo (R$/h)</text><text x="385" y="234" text-anchor="middle">Vazão de A (kg/h)</text></g></svg></div><figcaption>A inclinação da linha indica qual corrente custa menos. O círculo azul marca a solução nominal e o quadrado marrom, a robusta. Consulte a tabela para ler as vazões e os custos exatos.</figcaption></figure>`;
 }
 function executar(){limpar();const aviso=$('[data-aviso]');aviso.hidden=true;if(!form.reportValidity())return;const p=Object.fromEntries(campos.map(([k])=>[k,form.elements[k].valueAsNumber]));if(p.minimo>p.maximo||p.a-p.da<0||p.a+p.da>1||p.b-p.db<0||p.b+p.db>1){aviso.hidden=false;aviso.textContent='Confira a ordem dos teores e os extremos de composição (0 a 1).';return;}
 const sel=$('[data-casos]').value,rs=cases.filter(([id])=>sel==='todos'||id===sel).map(([id,nome,cor])=>({id,nome,cor,solucao:mistura({...p,robusto:id==='robusto'})}));resultado={parametros:p,casos:rs};$('[data-csv]').disabled=$('[data-json]').disabled=false;
 const linhas=rs.map(r=>{const z=r.solucao;if(!z)return `<tr><th scope="row">${r.nome}</th><td colspan="6">Inviável</td></tr>`;const cs=r.id==='robusto'?[p.a-p.da,p.a+p.da].flatMap(a=>[p.b-p.db,p.b+p.db].map(b=>(a*z.qa+b*z.qb)/p.F)):[(p.a*z.qa+p.b*z.qb)/p.F];const at=[];if(Math.abs(z.qa-p.capA)<1e-7)at.push('Capacidade A');if(Math.abs(z.qb-p.capB)<1e-7)at.push('Capacidade B');if(z.qa<1e-7||z.qb<1e-7)at.push('Não negatividade');if(cs.some(v=>Math.abs(v-p.minimo)<1e-7))at.push('Teor mínimo');if(cs.some(v=>Math.abs(v-p.maximo)<1e-7))at.push('Teor máximo');Object.assign(z,{teorMin:Math.min(...cs),teorMax:Math.max(...cs),restricoesAtivas:at});return `<tr><th scope="row">${r.nome}</th><td>${fmt(z.lo)} a ${fmt(z.hi)}</td><td>${fmt(z.qa)}</td><td>${fmt(z.qb)}</td><td>${fmt(z.custo)}</td><td>${fmt(Math.min(...cs))} a ${fmt(Math.max(...cs))}</td><td>${at.join(', ')||'Nenhuma desigualdade ativa'}</td></tr>`;}).join('');
 const nom=rs.find(r=>r.id==='nominal')?.solucao,rob=rs.find(r=>r.id==='robusto')?.solucao;$('[data-estado]').textContent='Cálculo concluído. '+(p.cA===p.cB?'Custos iguais: toda vazão viável é ótima. ':'')+(nom&&rob?'Preço da robustez: R$ '+fmt(rob.custo-nom.custo)+'/h.':rs.some(r=>!r.solucao)?'Um ou mais casos ficaram inviáveis. Compare as capacidades com a produção e confira se a faixa de teor é atingível.':'');out.innerHTML=desenhar(p,rs)+`<div class="sl-tabela"><table><caption>Resultados da otimização</caption><thead><tr>${['Caso','Faixa viável A (kg/h)','A ótima (kg/h)','B ótima (kg/h)','Custo (R$/h)','Faixa de teor','Restrições ativas'].map(v=>`<th scope="col">${v}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table></div>`;
 }
 form.addEventListener('submit',e=>{e.preventDefault();executar();});form.addEventListener('input',e=>{if(e.target.type==='number')limpar();});$('[data-cenario]').addEventListener('change',preset);$('[data-reset]').addEventListener('click',preset);$('[data-casos]').addEventListener('change',executar);
 $('[data-csv]').addEventListener('click',()=>{if(resultado)baixar('otimizacao.csv','caso,viavel,qa,qb,custo,lo,hi,teor_min,teor_max,restricoes_ativas\n'+resultado.casos.map(({id,solucao:z})=>[id,Boolean(z),z?.qa??'',z?.qb??'',z?.custo??'',z?.lo??'',z?.hi??'',z?.teorMin??'',z?.teorMax??'',(z?.restricoesAtivas??[]).join(';')].join(',')).join('\n'),'text/csv;charset=utf-8');});$('[data-json]').addEventListener('click',()=>{if(resultado)baixar('otimizacao.json',JSON.stringify(resultado,null,2),'application/json');});preset();return ()=>el.replaceChildren();
}
