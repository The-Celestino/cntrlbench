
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

const colors=["#718096","#b76c13","#127eaa"];
function chart(rows,col,lo,hi,title,unit,threshold=null,reference=null){
 const X=60,W=650,B=156,Y=25;const xp=t=>X+t/120*W,yp=v=>B-(v-lo)/(hi-lo)*(B-Y);
 const points=(dados,key)=>dados.filter((_,j)=>j%4===0||j===dados.length-1).map(d=>xp(d.t).toFixed(2)+","+yp(d[key]).toFixed(2)).join(" ");
 const refPath=reference?rows[0].dados.map((d,j,a)=>j===0?`M${xp(d.t)} ${yp(d[reference])}`:`H${xp(d.t)}V${yp(d[reference])}`).join(""):"";
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 735 205" role="img" aria-label="${title}"><rect width="735" height="205" fill="#fff"/><g font-family="Arial,sans-serif" font-size="12" fill="#253d53"><text x="${X}" y="16" font-weight="bold">${title} (${unit})</text><rect x="${xp(20)}" y="${Y}" width="${xp(65)-xp(20)}" height="${B-Y}" fill="#dbe5ed" opacity=".55"/>${Array.from({length:5},(_,j)=>{const v=lo+(hi-lo)*j/4,y=yp(v);return `<path d="M${X} ${y}H${X+W}" stroke="#dae2e9"/><text x="${X-7}" y="${y+4}" text-anchor="end">${v.toFixed(2)}</text>`}).join("")}${[10,20,65,80].map(t=>`<path d="M${xp(t)} ${Y}V${B}" stroke="#94a3b8" stroke-dasharray="2 4"/>`).join("")}${rows.map((r,i)=>`<polyline stroke="${colors[i]}" stroke-width="2.2" fill="none" points="${points(r.dados,col)}"/>`).join("")}${threshold===null?"":`<path d="M${X} ${yp(threshold)}H${X+W}" stroke="${col==="h"?"#c4494b":"#253d53"}" stroke-dasharray="7 5"/>`}${reference?`<path d="${refPath}" stroke="#253d53" stroke-dasharray="6 4" fill="none"/>`:""}${[0,20,40,60,80,100,120].map(t=>`<text x="${xp(t)}" y="176" text-anchor="middle">${t}</text>`).join("")}<text x="385" y="198" text-anchor="middle">Tempo (min)</text></g></svg>`;
}
export {simularRestricoes};
export function montarRestricoes(el){
 if(!el)return;
 el.innerHTML=`<div class="estudo-ampliado"><h3>Inventário e anti-windup</h3><p>Modelo didático. A proteção não substitui intertravamentos independentes.</p><div style="display:flex;flex-wrap:wrap;gap:1rem"><label>Piso (m) <input name="piso" type="number" min=".25" max=".4" step=".01" value=".30"></label><label>λ (min) <input name="lambda" type="number" min=".3" max="1.5" step=".1" value=".6"></label><label>Viés LT (m) <input name="vies" type="number" min="-.03" max=".03" step=".005" value="0"></label><label>Ganho válvula <input name="fator" type="number" min=".9" max="1.1" step=".02" value="1"></label><label>Ruído σ (m) <input name="ruido" type="number" min="0" max=".02" step=".005" value="0"></label></div><p><button type="button" data-run>Simular</button> <button type="button" data-csv>Exportar CSV</button></p><p style="font-size:.9rem"><span style="color:#718096">● PI sem proteção</span> · <span style="color:#b76c13">● Override sem tracking</span> · <span style="color:#127eaa">● Override + tracking</span></p><p style="font-size:.85rem">Faixa sombreada: alimentação reduzida (20–65 min). Tracejado vermelho: piso operacional; tracejado escuro: demanda ou limite físico do comando. Linhas verticais: eventos aos 10, 20, 65 e 80 min.</p><div data-graficos></div><div data-metricas></div><p><a href="https://the-celestino.github.io/cntrlbench/assuntos/override.html">Estudo completo</a> · <a href="https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/override.ipynb">Notebook</a></p></div>`;
 let rows=[];
 function executar(){
  const opts={};for(const input of el.querySelectorAll("input")){if(!input.checkValidity()||!Number.isFinite(input.valueAsNumber)){input.reportValidity();return;}opts[input.name]=input.valueAsNumber;}
  rows=["livre","override","tracking"].map(modo=>simularRestricoes({...opts,modo}));
  const vals=k=>rows.flatMap(r=>r.dados.map(d=>d[k]));
  el.querySelector("[data-graficos]").innerHTML=chart(rows,"h",Math.min(.1,opts.piso,...vals("h")),Math.max(.6,opts.piso,...vals("h")),"Inventário","m",opts.piso)+chart(rows,"q",Math.min(3.5,...vals("q"),...vals("r"))-.1,Math.max(4.5,...vals("q"),...vals("r"))+.1,"Retirada e demanda","L/min",null,"r")+chart(rows,"u",Math.min(3.5,...vals("u"))-.1,Math.max(7.3,...vals("u"))+.1,"Comando aplicado","L/min",7.3)+chart(rows,"v",Math.min(3.5,...vals("v"))-.1,Math.max(4.5,...vals("v"))+.1,"Pedido do PI antes da seleção","L/min");
  el.querySelector("[data-metricas]").innerHTML='<div style="overflow:auto"><table><thead><tr><th>Estratégia</th><th>h mínimo (m)</th><th>Violação (m·min)</th><th>IAE (L)</th><th>IAE retomada (L)</th><th>Limitação (min)</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><th>'+["PI sem proteção","Override sem tracking","Override + tracking"][i]+(r.metricas.completo?"":" (interrompido)")+'</th>'+["hmin","violacao","iae","retomada","limite"].map(k=>'<td>'+r.metricas[k].toFixed(3)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 }
 function exportar(){if(!rows.length)return;const csv="modo,t,h,q,r,entrada,teto,v,u\n"+rows.map((r,i)=>r.dados.map(d=>[["livre","override","tracking"][i],...Object.values(d)].join(",")).join("\n")).join("\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="restricoes.csv";a.click();URL.revokeObjectURL(url);}
 el.querySelector("[data-run]").addEventListener("click",executar);el.querySelector("[data-csv]").addEventListener("click",exportar);executar();return ()=>el.replaceChildren();
}
