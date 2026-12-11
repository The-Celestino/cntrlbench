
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
export function simularEstados(modo,{vel=1,fatorA=1.1,fatorB=1.2,limite=3,ruido=.01,referencia=1,massa=1.2}={}){
 let rows=[],tmax,dt,x,f,u,gain;
 if(modo==="regulador"){gain=ackermann(A,B,poly([-.1,-2,-.5].map(v=>v*vel)));tmax=30;dt=.01;x=[1,1,1];u=x=>clip(-dot(gain,x),limite);f=(_,x)=>add(scale(mv(A,x),fatorA),scale(B,fatorB*u(x)));}
 else if(modo==="observador"){gain=ackermann(A,B,poly([-10,-10,-10]));let ke=ackermann(tr(A),C,poly([-vel,-vel,-vel]));tmax=2;dt=.002;x=[1,1,1,0,0,0];u=x=>-dot(gain,x.slice(3));f=(t,z)=>{let p=z.slice(0,3),h=z.slice(3),v=u(z),inov=p[0]+ruido*Math.sin(2*Math.PI*7*t)-h[0];return [...add(scale(mv(A,p),fatorA),scale(B,fatorB*v)),...add(add(mv(A,h),scale(B,v)),scale(ke,inov))];};}
 else {gain=KS;tmax=10;dt=.005;x=[0,0,0,0,0];let M=10*massa,ar=AP.map(r=>r.slice());ar[2][1]=-9.8/M;ar[3][1]=(M+1)*9.8/(M*.5);let br=[0,0,1/M,-1/(M*.5)];u=x=>clip(-dot(gain,x),limite);f=(_,z)=>[...add(mv(ar,z.slice(0,4)),scale(br,u(z))),referencia-z[0]];}
 const N=Math.round(tmax/dt);for(let i=0;i<=N;i++){const t=i*dt;rows.push({t,y:x[0],aux:modo==="observador"?Math.hypot(...x.slice(0,3).map((v,k)=>v-x[k+3])):modo==="servo"?x[1]*180/Math.PI:x[1],u:u(x),estimado:modo==="observador"?x[3]:null});if(i<N)x=rk4(f,x,t,dt);}
 if(rows.some(r=>!Number.isFinite(r.y)||!Number.isFinite(r.u)))throw Error("Simulação divergiu");
 const area=rows.slice(1).reduce((s,r,i)=>s+dt*(Math.abs(r.y-(modo==="servo"?referencia:0))+Math.abs(rows[i].y-(modo==="servo"?referencia:0)))/2,0);
 return {rows,gain,iae:area,pico:Math.max(...rows.map(r=>Math.abs(r.u))),final:rows.at(-1).y,maxAux:Math.max(...rows.map(r=>Math.abs(r.aux)))};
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
export function montarProjetoEstados(el,inicial="regulador"){
 if(!el)return ()=>{};const link="https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/projeto-estados.ipynb";
 el.innerHTML='<div class="estudo-ampliado"><h3>Laboratório integrado · Ackermann e RK4 explícitos</h3><p>Exemplos MATLAB da ENGF96. O mesmo notebook reúne regulador, observador e servo; não usa LQR/LQI.</p><label>Experimento <select name="modo"><option value="regulador">Regulador</option><option value="observador">Observador</option><option value="servo">Servomecanismo do pêndulo</option></select></label><form><div data-campos style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:12px 0"></div><button type="submit">Simular</button> <button type="button" data-csv>Exportar CSV</button></form><p data-erro role="status"></p><div data-out></div><p><a href="'+link+'">Notebook integrado no Colab</a></p></div>';
 const sel=el.querySelector("select"),form=el.querySelector("form"),campos=el.querySelector("[data-campos]"),out=el.querySelector("[data-out]");let dados=null;sel.value=inicial;
 function ajustar(){const m=sel.value;campos.innerHTML=m==="regulador"?campo("vel","Fator dos polos",1,.5,3,.1)+campo("fatorA","Fator A",1.1,.8,1.2,.05)+campo("fatorB","Fator B",1.2,.8,1.2,.05)+campo("limite","Limite de comando",3,1,15,1):m==="observador"?campo("vel","Módulo do polo do observador",10,3,15,1)+campo("fatorA","Fator A",1.1,.8,1.2,.05)+campo("fatorB","Fator B",1.2,.8,1.2,.05)+campo("ruido","Amplitude do ruído",.01,0,.03,.005):campo("referencia","Posição de referência (m)",1,.1,1,.1)+campo("massa","Fator da massa do carro",1.2,.8,1.2,.05)+campo("limite","Limite de força (N)",30,10,50,5);executar();}
 function executar(){if(!form.reportValidity())return;const op=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,+v])),modo=sel.value;try{dados=simularEstados(modo,op);el.querySelector("[data-erro]").textContent="";}catch(e){dados=null;out.innerHTML="";el.querySelector("[data-erro]").textContent=e.message;return;}
 let d=dados.rows,series=[{color:"#127eaa",data:d.map(p=>[p.t,p.y])}];if(modo==="observador")series.push({color:"#d68b2c",data:d.map(p=>[p.t,p.estimado])});if(modo==="servo")series.push({color:"#718096",data:d.map(p=>[p.t,op.referencia])});
 out.innerHTML='<p><strong>Ganho K:</strong> '+dados.gain.map(fmt).join(" · ")+'</p><p>IAE da saída: '+fmt(dados.iae)+' · pico de comando: '+fmt(dados.pico)+' · saída final: '+fmt(dados.final)+'</p>'+grafico(series,modo==="servo"?"Posição (m) · azul: real, cinza: referência":modo==="observador"?"Saída · azul: real, laranja: estimada":"Saída x₁")+grafico([{color:"#d68b2c",data:d.map(p=>[p.t,p.aux])}],modo==="observador"?"Norma do erro de estimação":modo==="servo"?"Ângulo (°)":"Estado x₂")+grafico([{color:"#127eaa",data:d.map(p=>[p.t,p.u])}],modo==="servo"?"Força (N)":"Comando u")+(modo==="servo"&&dados.maxAux>15?"<p>Atenção: ângulo elevado; a aproximação linear pode perder validade.</p>":"");}
 sel.addEventListener("change",ajustar);form.addEventListener("submit",e=>{e.preventDefault();executar()});el.querySelector("[data-csv]").addEventListener("click",()=>{if(!dados)return;let csv="t,y,aux,u,estimado\n"+dados.rows.map(p=>[p.t,p.y,p.aux,p.u,p.estimado??""].join(",")).join("\n");let url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));let a=document.createElement("a");a.href=url;a.download=sel.value+".csv";a.click();URL.revokeObjectURL(url);});ajustar();return ()=>el.replaceChildren();
}
export function montarOtimizacaoEstacionaria(el){if(!el)return ()=>{};el.innerHTML='<div class="estudo-ampliado"><h3>Laboratório · referências viáveis e custo mínimo</h3><p>Pêndulo da disciplina: a solução estacionária admite qualquer posição sem limite de trilho, mas exige ângulo zero e força zero. Mistura: eliminação do balanço e interseção de intervalos.</p><form><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px">'+campo("pos","Posição pedida (m)",10,0,10,.5)+campo("ang","Ângulo pedido (°)",2,-10,10,1)+campo("capA","Capacidade A (kg/h)",55,35,75,1)+campo("minimo","Teor mínimo",.22,.18,.27,.01)+campo("maximo","Teor máximo",.28,.23,.34,.01)+'</div><p><button type="submit">Calcular</button></p></form><div data-out></div><p><a href="https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/otimizacao-estacionaria.ipynb">Notebook no Colab</a></p></div>';
 const f=el.querySelector("form"),out=el.querySelector("[data-out]");function run(){if(!f.reportValidity())return;let p=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,+v]));let a=mistura(p),b=mistura({...p,robusto:true});
 out.innerHTML='<h4>Equilíbrio do pêndulo</h4><p>Posição ótima: '+fmt(p.pos)+' m · ângulo: 0° · força: 0 N · custo J: '+fmt(.5*(p.ang*Math.PI/180)**2)+'</p><h4>Mistura</h4><table><thead><tr><th>Cenário</th><th>A (kg/h)</th><th>B (kg/h)</th><th>Custo (R$/h)</th></tr></thead><tbody>'+[[a,"Nominal"],[b,"Robusto"]].map(([s,n])=>s?'<tr><th>'+n+'</th><td>'+fmt(s.qa)+'</td><td>'+fmt(s.qb)+'</td><td>'+fmt(s.custo)+'</td></tr>':'<tr><th>'+n+'</th><td colspan="3">Inviável</td></tr>').join("")+'</tbody></table>';};f.addEventListener("submit",e=>{e.preventDefault();run()});run();return ()=>el.replaceChildren();}
