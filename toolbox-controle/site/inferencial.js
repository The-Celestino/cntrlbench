// Laboratório de controle inferencial a partir do PR #1 de rafaelott.
const N = 121, SP = 10, sample = 10;
const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const DEFAULT = {delay:8,drift:2,adjust:true,noise_scale:1,lab_noise:0,slope_scale:1,plant_rate:.15,disturbance:1.8,q:.12,r:.25,alpha:.5,ki:.065,limit:4,white_sigma:0,white_seed:96};
export function correct(t,r,prior=10,p=4) {
  if (![t,r,prior,p].every(Number.isFinite)||r<=0||p<0) throw new RangeError("Temperatura e variâncias inválidas.");
  const s=4*p+r,k=2*p/s,innovation=t-20-2*prior;
  return {prior,raw:(t-20)/2,k,weight:2*k,x:prior+k*innovation,p:(1-2*k)**2*p+k*k*r,innovation,s};
}
export function run(mode,options={}) {
  const c={...DEFAULT,...options};
  const ranges={delay:[0,40],drift:[-6,6],noise_scale:[0,5],lab_noise:[0,1],slope_scale:[.7,1.3],plant_rate:[.08,.25],disturbance:[0,4],q:[.001,2],r:[.01,10],alpha:[0,1],ki:[.005,.15],limit:[.5,4],white_sigma:[0,2],white_seed:[0,2**32-1]};
  if(!["aberta","laboratorio","inferencial","temperatura"].includes(mode)||Object.keys(c).some(k=>!(k in DEFAULT))||![c.delay,c.white_seed].every(Number.isInteger)||Object.entries(ranges).some(([k,[lo,hi]])=>!Number.isFinite(c[k])||c[k]<lo||c[k]>hi)) throw new RangeError("Cenário inválido");
  const data=[],labs=[],queue=new Map();
  let real=SP,prior=SP,p=4,u=0,offset=0,lastLab=SP;
  let estadoRuido=c.white_seed;
  const uniforme=()=>{
    estadoRuido=(Math.imul(1664525,estadoRuido)+1013904223)>>>0;
    return (estadoRuido+.5)/2**32;
  };
  for(let t=0;t<N;t++) {
    const branco=c.white_sigma*Math.sqrt(-2*Math.log(uniforme()))*Math.cos(2*Math.PI*uniforme());
    const noise=c.noise_scale*(.35*Math.sin(1.7*t)+.18*Math.sin(.63*t))+branco;
    const temperature=40+2*c.slope_scale*(real-SP)+noise+(t>=60?c.drift:0);
    const current=correct(temperature,c.r,prior,p);
    if(t%sample===0){
      const s={t,release:t+c.delay,lab:real+c.lab_noise*Math.sin(.73*t+.4),pred:current.x+offset,raw:current.x,direct:current.raw,role:t%20===0?"correção":"validação"};
      labs.push(s);queue.set(s.release,s);
    }
    const s=queue.get(t);
    if(s){lastLab=s.lab;if(c.adjust&&s.role==="correção") offset+=c.alpha*(s.lab-s.raw-offset);}
    const x=current.x+offset,y=mode==="laboratorio"?lastLab:mode==="temperatura"?current.raw:x;
    if(mode!=="aberta")u=clip(u+c.ki*(SP-y),-c.limit,c.limit);
    data.push({t,real,raw:current.x,x,u,offset,lastLab,sp:SP,direct:current.raw,temperature,innovation:current.innovation,s:current.s,p:current.p,k:current.k});
    real+=c.plant_rate*(SP+u+(t>=30?c.disturbance:0)-real);
    prior=SP+.85*(current.x-SP)+.15*u;p=.85**2*current.p+c.q;
  }
  return {data,labs};
}
export function metrics(sim,key="pred"){
  const err=sim.labs.filter(s=>s.role==="validação"&&s.release<N).map(s=>s[key]-s.lab),n=err.length;
  return {n,bias:n?err.reduce((a,b)=>a+b,0)/n:null,mae:n?err.reduce((a,b)=>a+Math.abs(b),0)/n:null,rmse:n?Math.sqrt(err.reduce((a,b)=>a+b*b,0)/n):null};
}
export function performance(sim,limit=4){
  const w=sim.data.slice(0,-1),e=w.map(r=>r.real-SP),sum=a=>a.reduce((x,y)=>x+y,0),ise=sum(e.map(v=>v*v));
  return {iae:sum(e.map(Math.abs)),ise,itae:sum(e.map((v,i)=>w[i].t*Math.abs(v))),peak:Math.max(...e.map(Math.abs)),rmse:Math.sqrt(ise/e.length),tv:sum(w.map((r,i)=>Math.abs(r.u-(i?w[i-1].u:0)))),saturation:w.filter(r=>Math.abs(r.u)>=limit-1e-9).length,final_error:sim.data.at(-1).real-SP};
}
export function sweep(options={}){
  return [0,8,16,24,32,40].flatMap(delay=>[-6,-3,0,3,6].map(drift=>{
    const c={...options,delay,drift},lab=performance(run("laboratorio",c),c.limit).iae,inf=performance(run("inferencial",c),c.limit).iae;
    return {delay,drift,lab,inf,delta:lab-inf};
  }));
}

export function montarInferencial(pai) {
  const painel = document.createElement("section");
  painel.className = "inf-lab";
  painel.innerHTML = `
  <h2>Estimativa de concentração</h2>
  <p>O ensaio usa dados simulados para comparar três formas de manter a concentração em 10%.</p>
  <p>A concentração não é medida a todo instante. Neste exemplo, a temperatura ajuda a estimá-la enquanto o resultado do laboratório não chega.</p>
  <h3>1 · Quanto confiar no termômetro?</h3>
  <p>Mantenha a temperatura em <strong>42 °C</strong> e aumente a incerteza do termômetro. Observe como a estimativa se aproxima da previsão inicial de <strong>10,00%</strong>.</p>
  <div class="inf-fields">
    <label>Temperatura medida (°C)<input id="inf-temp" type="number" min="20" max="60" step="0.1" value="42"></label>
    <label>Incerteza do termômetro (variância em °C²)<input id="inf-var" type="number" min="0.1" max="100" step="0.1" value="9"></label>
  </div>
  <p class="inf-result" id="inf-single" role="status"></p>
  <h3>2 · E quando o laudo chega depois?</h3>
  <p>Escolha o atraso do laudo e clique em <strong>Simular cenário</strong>. No gráfico de 120 min, o processo muda no minuto 30 e o desvio do termômetro começa no minuto 60. Os pontos marcam as coletas, feitas a cada 10 min.</p>
  <div class="inf-fields">
    <label>Atraso do laudo (min)<input id="inf-delay" type="number" min="0" max="40" step="1" value="8"></label>
    <label>Desvio do termômetro (°C)<input id="inf-drift" type="number" min="-6" max="6" step="0.1" value="2"></label>
    <label><input id="inf-adjust" type="checkbox" checked> Usar laudos alternados para corrigir a estimativa</label>
  </div>
  <details open><summary>Parâmetros da planta, estimador e controlador</summary>
  <p>Os parâmetros permitem simular diferenças entre o processo e o modelo usado pelo estimador. Q e R são valores de sintonia do filtro, não os valores de amplitude do ruído.</p>
  <div class="inf-fields" id="inf-extra"></div></details>
  <label>Ensaio predefinido <select id="inf-preset"><option value="nominal">Nominal</option><option value="imediato">Laudo imediato com desvio alto</option><option value="ruido">Ruído e erro de laudo</option><option value="modelo">Erro de modelo</option><option value="saturacao">Atuador limitado</option><option value="sem">Sem correção de viés</option></select></label>
  <button type="button" id="inf-apply">Carregar cenário</button>
  <button type="button" id="inf-run">Simular cenário</button>
  <button type="button" id="inf-reset">Restaurar exemplo</button>
  <p id="inf-state" role="status"></p>
  <div id="inf-results">
    <div id="inf-open"></div><p id="inf-score"></p>
    <details><summary>Conferir coleta, liberação e validação</summary>
      <p>Compare o laudo com a estimativa do momento da <strong>coleta</strong>, não com a da liberação. Laudos pendentes não contam. Nos resultados abaixo, um erro médio positivo indica que a estimativa ficou acima do laboratório, em média. O RMSE mede o tamanho dos erros sem que os positivos anulem os negativos. Ambos são expressos em pontos percentuais (pp).</p>
      <div class="inf-scroll"><table><caption>Laudos da simulação em malha aberta</caption><thead><tr><th>Coleta (min)</th><th>Liberação (min)</th><th>Uso</th><th>Laudo (%)</th><th>Estimativa na coleta (%)</th></tr></thead><tbody id="inf-samples"></tbody></table></div>
    </details>
    <h3>3 · O que muda quando a estimativa controla a planta?</h3>
    <p>O mesmo controlador recebe o último laudo disponível, a concentração calculada diretamente pela temperatura ou a estimativa do filtro. Compare as curvas e veja qual se aproxima mais de 10%. A concentração real simulada é usada apenas para avaliar os resultados.</p>
    <div class="inf-comparacao"><div id="inf-loop"></div><div id="inf-action"></div></div><p id="inf-perf"></p>
    <div class="inf-scroll" id="inf-metrics"></div>
    <h3>4 · Diagnóstico do estimador</h3><div id="inf-innovation"></div><div id="inf-variance"></div>
    <p>A inovação é a diferença entre a temperatura medida e a prevista. Se ela permanece deslocada, pode haver um erro de modelo ou de calibração. P representa a variância interna do filtro e não inclui a incerteza da correção por laudo.</p>
    <h3>5 · Efeito do atraso e do desvio</h3>
    <p>O ensaio compara 30 combinações de atraso do laudo e desvio do termômetro, mantendo os outros parâmetros escolhidos.</p>
    <p id="inf-map-summary"></p>
    <button type="button" id="inf-export">Exportar séries e laudos CSV</button>
    <details><summary>Hipóteses e unidades do modelo</summary>
      <p>O cálculo avança de minuto em minuto. A mudança nominal no processo é de 1,8 ponto percentual (configurável) e não é informada ao estimador. Os três modos recebem a mesma mudança e o mesmo padrão de ruído do termômetro. Os campos da etapa 1 não alteram este cenário.</p>
      <p>Por padrão, o laboratório mede sem erro; a amplitude de erro é configurável. Antes do primeiro laudo, o controle por laudo parte de 10%. Na avaliação da estimativa em malha aberta, os laudos alternam entre correção e validação. Na comparação em malha fechada, o controle por laudo usa todos os resultados liberados. A temperatura direta não usa laudos. O filtro usa apenas laudos de correção. O comando é limitado, e seu próprio valor limitado é usado no próximo passo.</p>
    </details>
  </div>
  <p><a href="https://the-celestino.github.io/cntrlbench/assuntos/inferencial.html">Ler o estudo e abrir o notebook</a></p>`;
  pai.append(painel);
  const el = id => painel.querySelector("#inf-" + id);
  const fields=[
    ["noise_scale","Escala da variação térmica periódica",0,5,.1],["lab_noise","Erro do laudo (pp, amplitude)",0,1,.1],
    ["white_sigma","Ruído branco do termômetro, σ (°C)",0,2,.05],["white_seed","Semente do ruído branco",0,2**32-1,1],
    ["slope_scale","Sensibilidade real / nominal",.7,1.3,.05],["plant_rate","Fração da resposta por minuto",.08,.25,.01],
    ["disturbance","Carga (pp)",0,4,.1],["q","Q (pp²)",.001,2,.001],["r","R (°C²)",.01,10,.01],
    ["alpha","Peso da correção por laudo",0,1,.05],["ki","Ganho integral por minuto",.005,.15,.005],["limit","Limite simétrico do comando",.5,4,.1]];
  el("extra").innerHTML=fields.map(([k,label,min,max,step])=>`<label>${label}<input id="inf-${k}" type="number" min="${min}" max="${max}" step="${step}" value="${DEFAULT[k]}"></label>`).join("");
  const fmt=(v,n=2)=>v.toLocaleString("pt-BR",{minimumFractionDigits:n,maximumFractionDigits:n});
  const palette=["#164769","#ab521c","#05786c","#543f8e","#a43863"];
  const dashes=["","7 4","2 3","9 3 2 3","5 3"];
  function graph(id,title,unit,series) {
    const all=series.flatMap(s=>s.points.map(p=>p[1]));
    const mn=Math.min(...all),mx=Math.max(...all), pad=Math.max((mx-mn)*.12,.15);
    const lo=mn-pad, hi=mx+pad;
    const X=t=>56+528*t/120, Y=v=>150-128*(v-lo)/(hi-lo);
    let svg=`<svg viewBox="0 0 600 192" role="img" aria-label="${title}"><title>${title}</title>`;
    for(let i=0;i<5;i++){
      const v=lo+(hi-lo)*i/4,y=Y(v),x=X(i*30);
      svg+=`<path d="M56 ${y}H584" stroke="#d3dfe4"/><text x="50" y="${y+4}" text-anchor="end">${fmt(v,1)}</text><text x="${x}" y="167" text-anchor="middle">${30*i}</text>`;
    }
    svg+=`<text x="56" y="13">${unit}</text><text x="320" y="186" text-anchor="middle">Tempo (min)</text>`;
    let key="";
    series.forEach(({label,points,dots},i)=>{
      if(dots) {
        for(const [t,v] of points) svg+=`<circle cx="${X(t)}" cy="${Y(v)}" r="3.5" stroke="${palette[i]}" fill="white"><title>Coleta: ${t} min · ${fmt(v)}%</title></circle>`;
      } else {
        svg+=`<polyline fill="none" stroke="${palette[i]}" stroke-width="2.3" stroke-dasharray="${dashes[i]}" points="${points.map(([t,v])=>X(t).toFixed(2)+","+Y(v).toFixed(2)).join(" ")}"/>`;
      }
      key+=`<span><i style="border-color:${palette[i]};border-top-style:${dots||i===2?"dotted":i===1||i===3?"dashed":"solid"}"></i>${label}</span>`;
    });
    el(id).innerHTML=`<figure><figcaption>${title}</figcaption><div class="inf-scroll">${svg}</svg></div><div class="inf-key">${key}</div></figure>`;
  }
  const series=(s,k,label)=>({label,points:s.data.map(r=>[r.t,r[k]])});
  function single(){
    if(!["temp","var"].every(id=>el(id).value!==""&&el(id).validity.valid)){
      el("single").textContent="Informe uma temperatura de 20 a 60 °C e uma variância de 0,1 a 100 °C²."; return;
    }
    const v=correct(el("temp").valueAsNumber,el("var").valueAsNumber);
    el("single").textContent=`A previsão inicial é 10,00% e a temperatura sozinha indica ${fmt(v.raw)}%. O filtro combina as duas informações e estima ${fmt(v.x)}%. A leitura tem peso de ${fmt(100*v.weight,1)}%, com ganho K de ${fmt(v.k,3)} pp/°C. A inovação é ${fmt(v.innovation)} °C e a variância posterior é ${fmt(v.p,3)} pp².`;
  }
  let last;
  el("export").addEventListener("click",()=>{
    if(!last)return;
    const lines=["tipo,modo,t_min,real_pp,kalman_pp,estimativa_pp,temperatura_direta_pp,comando,temperatura_C,inovacao_C,P_pp2,offset_pp,liberacao_min,laudo_pp,uso"];
    for(const mode of ["open","inf","lab","direct"]){const sim=last[mode];for(const r of sim.data)lines.push(["serie",mode,r.t,r.real,r.raw,r.x,r.direct,r.u,r.temperature,r.innovation,r.p,r.offset,"","",""].join(","));for(const s of sim.labs)lines.push(["laudo",mode,s.t,"",s.raw,s.pred,s.direct,"","","","","",s.release,s.release<N?s.lab:"",s.role].join(","));}
    const url=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="inferencial-series.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  function render(){
    if(!["delay","drift",...fields.map(f=>f[0])].every(id=>el(id).value!==""&&el(id).validity.valid)){
      el("state").textContent="Cenário inválido. Confira os limites dos parâmetros.";
      el("results").hidden=true;return;
    }
    const c={delay:el("delay").valueAsNumber,drift:el("drift").valueAsNumber,adjust:el("adjust").checked,...Object.fromEntries(fields.map(([k])=>[k,el(k).valueAsNumber]))};
    const open=run("aberta",c),inf=run("inferencial",c),lab=run("laboratorio",c),direct=run("temperatura",c);
    last={c,open,inf,lab,direct};
    graph("open","Concentração e amostras já liberadas","Concentração (%)",[
      series(open,"real","Real simulada"),series(open,"raw","Antes do ajuste de viés"),series(open,"x","Estimativa em uso"),series(open,"direct","Temperatura direta"),
      {label:"Laudo na coleta",dots:true,points:open.labs.filter(s=>s.release<=120).map(s=>[s.t,s.lab])}]);
    const a=metrics(open,"raw"),b=metrics(open,"pred"),d=metrics(open,"direct");
    el("score").textContent=`A comparação usa ${b.n} laudos simulados reservados. O RMSE da temperatura direta é ${fmt(d.rmse)} pp. Sem ajuste de viés, o Kalman tem erro médio de ${fmt(a.bias)} pp e RMSE de ${fmt(a.rmse)} pp. Com a configuração escolhida, o erro médio é ${fmt(b.bias)} pp, o RMSE é ${fmt(b.rmse)} pp e o MAE é ${fmt(b.mae)} pp.`;
    el("samples").innerHTML=open.labs.map(s=>`<tr><td>${s.t}</td><td>${s.release}${s.release>120?" (pendente)":""}</td><td>${s.role}</td><td>${s.release>120?"—":fmt(s.lab)}</td><td>${fmt(s.pred)}</td></tr>`).join("");
    graph("loop","Concentração sob as estratégias de controle","Concentração (%)",[
      series(inf,"sp","Referência"),series(lab,"real","Real · controle por laudo"),series(inf,"real","Real · controle inferencial"),series(direct,"real","Real · temperatura direta"),series(inf,"x","Estimativa usada no controle")]);
    graph("action","Ação aplicada pelo mesmo regulador","Comando (pp)",[
      series(lab,"u","Por laudo"),series(inf,"u","Por estimativa"),series(direct,"u","Por temperatura")]);
    const results=[["Laudo",lab],["Temperatura direta",direct],["Inferencial",inf]].map(([name,sim])=>[name,performance(sim,c.limit)]);
    const cols=[["iae","IAE (pp·min)"],["ise","ISE (pp²·min)"],["itae","ITAE (pp·min²)"],["rmse","RMSE (pp)"],["peak","Pico (pp)"],["tv","Variação do comando (pp)"],["saturation","Saturação (min)"],["final_error","Erro final (pp)"]];
    el("metrics").innerHTML=`<table><caption>Tabela 1. Indicadores na janela de 120 min (valor real simulado)</caption><thead><tr><th>Estratégia</th>${cols.map(x=>`<th>${x[1]}</th>`).join("")}</tr></thead><tbody>${results.map(([n,v])=>`<tr><th>${n}</th>${cols.map(([k])=>`<td>${fmt(v[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const sorted=[...results].sort((a,b)=>a[1].iae-b[1].iae);
    el("perf").textContent=`A estratégia ${sorted[0][0]} apresentou o menor IAE neste cenário (${fmt(sorted[0][1].iae)} pp·min). Avalie também saturação, pico e esforço de atuação.`;
    graph("innovation","Inovação térmica — malha aberta","°C",[series(open,"innovation","Inovação")]);
    graph("variance","Variância posterior do estado — malha aberta","pp²",[series(open,"p","P posterior")]);
    const grid=sweep(c), wins=grid.filter(r=>r.delta>1e-9).length;
    el("map-summary").textContent=`O controle inferencial apresentou menor IAE que o controle por laudo em ${wins} das ${grid.length} condições testadas.`;
    el("results").hidden=false;
    el("state").textContent=`Simulação concluída com atraso de ${c.delay} min, desvio de ${fmt(c.drift,1)} °C e correção de viés ${c.adjust?"ligada":"desligada"}.`;
  }
  ["temp","var"].forEach(id=>el(id).addEventListener("input",single));
  ["delay","drift","adjust",...fields.map(f=>f[0])].forEach(id=>el(id).addEventListener("input",()=>{
    el("state").textContent="Parâmetros alterados. Clique em Simular cenário para atualizar.";el("results").hidden=true;
  }));
  const presets={nominal:{},imediato:{delay:0,drift:6},ruido:{noise_scale:0,white_sigma:.6,lab_noise:.5},modelo:{slope_scale:.7,plant_rate:.08},saturacao:{limit:1},sem:{adjust:false}};
  el("apply").addEventListener("click",()=>{
    const c={...DEFAULT,...presets[el("preset").value]};
    for(const k of ["delay","drift",...fields.map(f=>f[0])])el(k).value=c[k];
    el("adjust").checked=c.adjust;render();
  });
  el("run").addEventListener("click",render);
  el("reset").addEventListener("click",()=>{
    ["temp","var","delay","drift",...fields.map(f=>f[0])].forEach(id=>el(id).value=el(id).defaultValue);
    el("adjust").checked=true;el("preset").value="nominal";single();render();
  });
  single();render();
}
