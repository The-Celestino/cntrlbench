
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
function simularRestricoes({modo="tracking",piso=.30,lambda=.6,fator=1,vies=0,ruido=0,dt=.05,tau=.8}={}){
 const A=1000*Math.PI*.1**2,kp=.8/lambda,ki=1/lambda,tt=.8;
 let h=.55,q=4,I=4,seed=96;const dados=[];
 for(let j=0;j<=Math.round(120/dt);j++){
  const t=j*dt,entrada=t>=20&&t<65?3.95:4,r=t<10?4:t<80?4.15:3.8;
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const hm=h+vies+ruido*Math.sqrt(3)*(2*seed/4294967296-1);
  const teto=clip(entrada+A*(hm-piso)/4,0,7.3),e=r-q,v=kp*e+I,u=clip(v,0,modo==="livre"?7.3:teto);
  dados.push({t,h,q,r,entrada,teto,v,u});
  I+=dt*(ki*e+(modo==="tracking"?(u-v)/tt:0));
  const qn=q+(fator*u-q)*(1-Math.exp(-dt/tau));
  h+=dt*(entrada-(q+qn)/2)/A;q=qn;
  if(h<0||h>.9)break;
 }
 const d=dados.slice(0,-1);
 return {dados,metricas:{hmin:Math.min(...dados.map(x=>x.h)),violacao:dt*d.reduce((s,x)=>s+Math.max(0,piso-x.h),0),iae:dt*d.reduce((s,x)=>s+Math.abs(x.r-x.q),0),retomada:dt*d.filter(x=>x.t>=80).reduce((s,x)=>s+Math.abs(x.r-x.q),0),limite:dt*d.filter(x=>modo!=="livre"&&x.v>x.teto+1e-6).length,completo:dados.length===Math.round(120/dt)+1}};
}

const colors=["#718096","#d68b2c","#127eaa"];
function chart(rows,col,lo,hi,title,unit,threshold=null){const X=60,W=650,B=156,Y=25;const xp=t=>X+t/120*W,yp=v=>B-(v-lo)/(hi-lo)*(B-Y);return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 735 205" role="img" aria-label="${title}"><rect width="735" height="205" fill="#fff"/><g font-family="Arial,sans-serif" font-size="12" fill="#253d53"><text x="${X}" y="16" font-weight="bold">${title} (${unit})</text>${Array.from({length:5},(_,j)=>{const v=lo+(hi-lo)*j/4,y=yp(v);return `<path d="M${X} ${y}H${X+W}" stroke="#dae2e9"/><text x="${X-7}" y="${y+4}" text-anchor="end">${v.toFixed(2)}</text>`}).join("")}${threshold===null?"":`<path d="M${X} ${yp(threshold)}H${X+W}" stroke="#c4494b" stroke-dasharray="7 5"/>`}${rows.map((r,i)=>`<polyline stroke="${colors[i]}" stroke-width="2.2" fill="none" points="${r.dados.filter((_,j)=>j%4===0).map(d=>xp(d.t).toFixed(2)+","+yp(d[col]).toFixed(2)).join(" ")}"/>`).join("")}${[0,20,40,60,80,100,120].map(t=>`<text x="${xp(t)}" y="176" text-anchor="middle">${t}</text>`).join("")}<text x="385" y="198" text-anchor="middle">Tempo (min)</text></g></svg>`;}
export {simularRestricoes};
export function montarRestricoes(el){
 if(!el)return;
 el.innerHTML=`<div class="estudo-ampliado"><h3>Inventário e anti-windup</h3><p>Modelo didático. A proteção não substitui intertravamentos independentes.</p><div style="display:flex;flex-wrap:wrap;gap:1rem"><label>Piso (m) <input name="piso" type="number" min=".25" max=".4" step=".01" value=".30"></label><label>λ (min) <input name="lambda" type="number" min=".3" max="1.5" step=".1" value=".6"></label><label>Viés LT (m) <input name="vies" type="number" min="-.03" max=".03" step=".005" value="0"></label><label>Ganho válvula <input name="fator" type="number" min=".9" max="1.1" step=".02" value="1"></label><label>Ruído σ (m) <input name="ruido" type="number" min="0" max=".02" step=".005" value="0"></label></div><p><button type="button" data-run>Simular</button> <button type="button" data-csv>Exportar CSV</button></p><p style="font-size:.9rem"><span style="color:#718096">● PI sem proteção</span> · <span style="color:#b76c13">● Override sem tracking</span> · <span style="color:#127eaa">● Override + tracking</span></p><div data-graficos></div><div data-metricas></div><p><a href="https://the-celestino.github.io/cntrlbench/assuntos/override.html">Estudo completo</a> · <a href="https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/override.ipynb">Notebook</a></p></div>`;
 let rows=[];
 function executar(){
  const opts={};for(const input of el.querySelectorAll("input")){if(!input.checkValidity()||!Number.isFinite(input.valueAsNumber)){input.reportValidity();return;}opts[input.name]=input.valueAsNumber;}
  rows=["livre","override","tracking"].map(modo=>simularRestricoes({...opts,modo}));
  const vals=k=>rows.flatMap(r=>r.dados.map(d=>d[k]));
  el.querySelector("[data-graficos]").innerHTML=chart(rows,"h",Math.min(.1,...vals("h")),Math.max(.6,...vals("h")),"Inventário","m",opts.piso)+chart(rows,"q",0,8,"Retirada","L/min")+chart(rows,"v",Math.min(0,...vals("v")),Math.max(6,...vals("v")),"Pedido PI","L/min");
  el.querySelector("[data-metricas]").innerHTML='<div style="overflow:auto"><table><thead><tr><th>Estratégia</th><th>h mínimo (m)</th><th>Violação (m·min)</th><th>IAE (L)</th><th>IAE retomada (L)</th><th>Limitação (min)</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><th>'+["PI sem proteção","Override sem tracking","Override + tracking"][i]+(r.metricas.completo?"":" (interrompido)")+'</th>'+["hmin","violacao","iae","retomada","limite"].map(k=>'<td>'+r.metricas[k].toFixed(3)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 }
 function exportar(){if(!rows.length)return;const csv="modo,t,h,q,r,entrada,teto,v,u\n"+rows.map((r,i)=>r.dados.map(d=>[["livre","override","tracking"][i],...Object.values(d)].join(",")).join("\n")).join("\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="restricoes.csv";a.click();URL.revokeObjectURL(url);}
 el.querySelector("[data-run]").addEventListener("click",executar);el.querySelector("[data-csv]").addEventListener("click",exportar);executar();return ()=>el.replaceChildren();
}
