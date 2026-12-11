export function simularAdaptativo(escalonado,{lam=25,fator=1,ruido=0,vies=0,qmax=400,carga=35,dt=.5}={}){
 const a=4.578,k=22;let h=20,v=h**3/(3*a),I=k*Math.sqrt(h),seed=17,last=I,clipping=0;const fila=Array(Math.round(1/dt)).fill(I),dados=[];
 for(let i=0;i<900/dt;i++){
 const t=i*dt,r=t<40?20:t<330?50:t<620?18:40;
 seed=(Math.imul(1664525,seed)+1013904223)>>>0;
 const hm=h+vies+ruido*(2*seed/4294967296-1),e=r-hm,hs=escalonado?Math.max(10,Math.min(60,hm)):40,K=2*Math.sqrt(hs)/k,tau=2*hs**2.5/(a*k),kp=tau/(K*(lam+1)),ki=kp/tau;
 const raw=kp*e+I,q=Math.max(0,Math.min(qmax,raw));I+=dt*(ki*e+(q-raw)/lam);
 const qa=fila.shift();fila.push(q);const L=t>=460&&t<510?carga:0,kout=k*(t>=400?fator:1),balanco=dt*(qa-kout*Math.sqrt(h)-L),vn=v+balanco,vc=Math.max(0,Math.min(73**3/(3*a),vn));
 clipping+=Math.abs(vc-vn);dados.push({t,r,h,hm,q,kp,ki,L,dq:Math.abs(q-last),sat:q===0||q===qmax,dV:vc-v,balanco});last=q;v=vc;h=Math.cbrt(3*a*v);
 }
 const sum=f=>dados.reduce((s,d)=>s+f(d),0);return {dados,metricas:{iae:dt*sum(d=>Math.abs(d.r-d.h)),tv:sum(d=>d.dq),sat:dt*sum(d=>+d.sat),fora:dt*sum(d=>+(d.h<10||d.h>60)),clipping}};
}
function grafico(a,b,key,label,ref=false){
 const w=740,h=235,x=t=>52+t/900*670,values=[...a.map(d=>d[key]),...b.map(d=>d[key]),...(ref?a.map(d=>d.r):[])],lo=Math.min(0,...values),hi=Math.max(...values)*1.08||1,y=v=>195-(v-lo)/(hi-lo)*166;
 const path=(d,k)=>d.filter((_,i)=>i%3===0).map((p,i)=>(i?'L':'M')+x(p.t).toFixed(2)+','+y(p[k]).toFixed(2)).join(' ');
 return '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+label+'" style="width:100%;height:auto;background:#fff;color:#24364a"><g font-family="system-ui" font-size="11" fill="#334155"><text x="52" y="16" font-size="13" font-weight="600">'+label+'</text>'+Array.from({length:5},(_,i)=>{let v=lo+(hi-lo)*i/4;return '<line x1="52" y1="'+y(v)+'" x2="722" y2="'+y(v)+'" stroke="#dce4ed"/><text x="45" y="'+(y(v)+4)+'" text-anchor="end">'+v.toFixed(1)+'</text>'}).join('')+Array.from({length:7},(_,i)=>'<text x="'+x(i*150)+'" y="213" text-anchor="middle">'+i*150+'</text>').join('')+'<text x="385" y="232" text-anchor="middle">Tempo (s)</text></g>'+(ref?'<path d="'+path(a,'r')+'" fill="none" stroke="#475569" stroke-dasharray="5 4"/>':'')+'<path d="'+path(a,key)+'" fill="none" stroke="#c47c27" stroke-width="2"/><path d="'+path(b,key)+'" fill="none" stroke="#087f9a" stroke-width="2"/></svg>';
}
export function montarAdaptativoPiloto(el){
 if(!el)return ()=>{};
 el.innerHTML='<div style="border:1px solid #cbd5e1;border-radius:12px;padding:16px"><h3>Laboratório: PI fixo × PI escalonado</h3><p>Unidades do artigo: cm, cm³/s e segundos. Ambos usam a mesma planta e saturação.</p><form style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px">'+[['lam','λ (s)',25,10,60,5],['fator','Fator descarga',1,.7,1.3,.05],['ruido','Ruído (cm)',0,0,1,.1],['vies','Viés (cm)',0,-1,1,.1],['qmax','Q máximo (cm³/s)',400,150,400,25],['carga','Carga (cm³/s)',35,0,60,5]].map(([k,l,v,min,max,step])=>'<label style="display:grid;gap:4px">'+l+'<input type="number" name="'+k+'" value="'+v+'" min="'+min+'" max="'+max+'" step="'+step+'" required style="width:100%"></label>').join('')+'<button type="submit">Simular</button><button type="button" data-csv>Exportar CSV</button></form><p><span style="color:#c47c27">■ PI fixo</span> &nbsp; <span style="color:#087f9a">■ PI escalonado</span> &nbsp; — referência</p><div data-out></div><p><small>Modelo de cone ideal. Ganhos pré-calculados por fórmula; não há identificação online. Os dados são sintéticos.</small></p></div>';
 const form=el.querySelector('form'),out=el.querySelector('[data-out]');let a,b;
 function atualizar(){if(!form.reportValidity())return;const p=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,Number(v)]));a=simularAdaptativo(false,p);b=simularAdaptativo(true,p);
 const m=[['IAE (cm·s)','iae'],['TV da vazão (cm³/s)','tv'],['Saturação (s)','sat'],['Fora da faixa (s)','fora'],['Clipping (cm³)','clipping']];
 out.innerHTML='<div style="overflow-x:auto"><table><thead><tr><th>Métrica</th><th>Fixo</th><th>Escalonado</th></tr></thead><tbody>'+m.map(([l,k])=>'<tr><td>'+l+'</td><td>'+a.metricas[k].toFixed(2)+'</td><td>'+b.metricas[k].toFixed(2)+'</td></tr>').join('')+'</tbody></table></div>'+grafico(a.dados,b.dados,'h','Nível (cm)',true)+grafico(a.dados,b.dados,'q','Vazão (cm³/s)')+grafico(a.dados,b.dados,'kp','Ganho proporcional');
 }
 form.addEventListener('submit',e=>{e.preventDefault();atualizar()});el.querySelector('[data-csv]').addEventListener('click',()=>{if(!a)return;const csv=['modo,t_s,r_cm,h_cm,hm_cm,q_cm3_s,kp,ki',...[['fixo',a],['escalonado',b]].flatMap(([m,s])=>s.dados.map(d=>[m,d.t,d.r,d.h,d.hm,d.q,d.kp,d.ki].join(',')))].join('\n');const u=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const l=document.createElement('a');l.href=u;l.download='adaptativo.csv';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});atualizar();return ()=>{el.innerHTML='';};
}
