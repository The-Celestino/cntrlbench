
const P0=1.01325,M=5,V0=.45,X0=.5;
const psat=T=>[10**(4.72583-1660.652/(T-1.461)),10**(4.07827-1343.943/(T-53.773))];
function bolha(x,P){let lo=333.4,hi=373.5;const f=T=>{const [b,t]=psat(T);return x*b+(1-x)*t-P;};if(f(lo)>0||f(hi)<0)throw Error("Fora da faixa de Antoine");for(let j=0;j<35;j++){const mid=(lo+hi)/2;if(f(mid)>0)hi=mid;else lo=mid;}return (lo+hi)/2;}
const vapor=(x,P)=>x*psat(bolha(x,P))[0]/P;
function inferir(T,P){const [b,t]=psat(T);return (P-t)/(b-t);}
const Z0=X0+V0*(vapor(X0,P0)-X0),dy=(vapor(X0+.0001,P0)-vapor(X0-.0001,P0))/.0002,den=1+V0*(dy-1),tau0=M/den,K0=-(vapor(X0,P0)-X0)/den;
function simularInferencial({modo="TP",atraso=6,dp=.08,viesT=0,viesP=0,ruido=0,lambda=8,dt=.1}={}){
 let x=X0,I=0,laudo=X0,seed=96;const hist=[],dados=[],kp=tau0/(Math.abs(K0)*lambda),ki=kp/tau0;
 for(let j=0;j<=Math.round(120/dt);j++){
  const t=j*dt,P=P0+(t>=35&&t<80?dp:0),z=Z0+(t>=20&&t<65?.04:0),r=t<90?.5:.48,T=bolha(x,P);hist.push(x);
  if(j%Math.round(3/dt)===0)laudo=hist[Math.max(0,j-Math.round(atraso/dt))];
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const Tm=T+viesT+ruido*Math.sqrt(3)*(2*seed/4294967296-1),est=modo==="lab"?laudo:inferir(Tm,modo==="TP"?P+viesP:P0),e=est-r,vraw=V0+kp*e+I,V=Math.max(.05,Math.min(.85,vraw));
  dados.push({t,x,est,r,P,T,V,erro:est-x});
  I+=dt*(ki*e+(V-vraw)/tau0);x+=dt*(z-(1-V)*x-V*vapor(x,P))/M;
 }
 const d=dados.slice(0,-1);
 return {dados,metricas:{IAE:dt*d.reduce((s,x)=>s+Math.abs(x.x-x.r),0),RMSE:Math.sqrt(dados.reduce((s,x)=>s+(x.est-x.x)**2,0)/dados.length),pico:Math.max(...dados.map(x=>Math.abs(x.x-x.r)))}};
}

const colors=["#718096","#d68b2c","#127eaa"];
function chart(rows,col,lo,hi,title,unit,reference=false){const X=60,W=650,B=156,Y=25;const xp=t=>X+t/120*W,yp=v=>B-(v-lo)/(hi-lo)*(B-Y);return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 735 205" role="img" aria-label="${title}"><rect width="735" height="205" fill="#fff"/><g font-family="Arial,sans-serif" font-size="12" fill="#253d53"><text x="${X}" y="16" font-weight="bold">${title} (${unit})</text>${Array.from({length:5},(_,j)=>{const v=lo+(hi-lo)*j/4,y=yp(v);return `<path d="M${X} ${y}H${X+W}" stroke="#dae2e9"/><text x="${X-7}" y="${y+4}" text-anchor="end">${v.toFixed(3)}</text>`}).join("")}${reference?`<polyline stroke="#222" stroke-dasharray="5 4" fill="none" points="${rows[0].dados.filter((_,j)=>j%2===0).map(d=>xp(d.t).toFixed(2)+","+yp(d.r).toFixed(2)).join(" ")}"/>`:""}${rows.map((r,i)=>`<polyline stroke="${colors[i]}" stroke-width="2.2" fill="none" points="${r.dados.filter((_,j)=>j%2===0).map(d=>xp(d.t).toFixed(2)+","+yp(d[col]).toFixed(2)).join(" ")}"/>`).join("")}${[0,20,40,60,80,100,120].map(t=>`<text x="${xp(t)}" y="176" text-anchor="middle">${t}</text>`).join("")}<text x="385" y="198" text-anchor="middle">Tempo (min)</text></g></svg>`;}
export {simularInferencial};
export function montarInferencialFlash(el){
 if(!el)return;
 el.innerHTML=`<div class="estudo-ampliado"><h3>Laboratório · composição de benzeno no líquido</h3><p>Modelo reduzido de estágio de equilíbrio; não representa a coluna completa do artigo.</p><div style="display:flex;flex-wrap:wrap;gap:1rem"><label>Atraso laudo (min) <input name="atraso" type="number" min="0" max="12" step="3" value="6"></label><label>Degrau P (bar) <input name="dp" type="number" min="0" max=".08" step=".01" value=".08"></label><label>Viés T (K) <input name="viesT" type="number" min="-.5" max=".5" step=".1" value="0"></label><label>Viés P (bar) <input name="viesP" type="number" min="-.01" max=".01" step=".005" value="0"></label><label>Ruído T σ (K) <input name="ruido" type="number" min="0" max=".2" step=".05" value="0"></label></div><p><button type="button" data-run>Simular</button> <button type="button" data-csv>Exportar CSV</button></p><p style="font-size:.9rem"><span style="color:#718096">● Laudo</span> · <span style="color:#b76c13">● Temperatura</span> · <span style="color:#127eaa">● T + P</span> · tracejado: referência</p><p data-erro role="status"></p><div data-graficos></div><div data-metricas></div><p><a href="https://the-celestino.github.io/cntrlbench/assuntos/inferencial.html">Estudo completo</a> · <a href="https://colab.research.google.com/github/The-Celestino/cntrlbench/blob/main/docs/downloads/notebooks/inferencial.ipynb">Notebook</a></p></div>`;
 let rows=[];
 function executar(){const opts={};for(const input of el.querySelectorAll("input")){if(!input.checkValidity()||!Number.isFinite(input.valueAsNumber)){input.reportValidity();return;}opts[input.name]=input.valueAsNumber;}
  try{rows=["lab","T","TP"].map(modo=>simularInferencial({...opts,modo}));el.querySelector("[data-erro]").textContent="";}catch(err){rows=[];el.querySelector("[data-erro]").textContent=err.message;el.querySelector("[data-graficos]").replaceChildren();el.querySelector("[data-metricas]").replaceChildren();return;}
  const vals=k=>rows.flatMap(r=>r.dados.map(d=>d[k]));
  el.querySelector("[data-graficos]").innerHTML=chart(rows,"x",Math.min(.4,...vals("x")),Math.max(.6,...vals("x")),"Composição líquida","mol/mol",true)+chart(rows,"erro",Math.min(-.02,...vals("erro")),Math.max(.02,...vals("erro")),"Erro de estimação","mol/mol")+chart(rows,"V",0,1,"Vazão de vapor","kmol/min");
  el.querySelector("[data-metricas]").innerHTML='<div style="overflow:auto"><table><thead><tr><th>Estratégia</th><th>IAE (mol/mol·min)</th><th>RMSE (mol/mol)</th><th>Pico de erro (mol/mol)</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><th>'+["Laudo atrasado","Temperatura (P fixa)","Soft sensor T + P"][i]+'</th>'+["IAE","RMSE","pico"].map(k=>'<td>'+r.metricas[k].toFixed(4)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 }
 function exportar(){if(!rows.length)return;const csv="modo,t,x,est,r,P,T,V,erro\n"+rows.map((r,i)=>r.dados.map(d=>[["lab","T","TP"][i],...Object.values(d)].join(",")).join("\n")).join("\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="inferencial.csv";a.click();URL.revokeObjectURL(url);}
 el.querySelector("[data-run]").addEventListener("click",executar);el.querySelector("[data-csv]").addEventListener("click",exportar);executar();return ()=>el.replaceChildren();
}
