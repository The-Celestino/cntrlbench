// Laboratório de controle inferencial a partir do PR #1 de rafaelott.
const N = 121, SP = 10, sample = 10;
const clip = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function correct(t, r, prior = 10, p = 4) {
  if (![t,r,prior,p].every(Number.isFinite) || r <= 0 || p < 0)
    throw new RangeError("Temperatura e variâncias inválidas.");
  const k = 2*p/(4*p+r);
  return {prior, raw:(t-20)/2, k, weight:2*k, x:prior+k*(t-20-2*prior), p:(1-2*k)*p};
}
// Ruído determinístico do termômetro (°C); igual em todos os cenários.
function noise(t) { return .35*Math.sin(1.7*t)+.18*Math.sin(.63*t); }
function run(mode, delay, drift, adjust=true) {
  if (!["aberta","laboratorio","inferencial"].includes(mode) ||
      !Number.isInteger(delay) || delay<0 || delay>40 ||
      !Number.isFinite(drift) || Math.abs(drift)>6) throw new RangeError("Cenário inválido");
  const data=[], labs=[], queue=new Map();
  let real=SP, prior=SP, p=4, u=0, offset=0, lastLab=SP;
  for(let t=0;t<N;t++) {
    const current=correct(20+2*real+noise(t)+(t>=60?drift:0), 0.25,prior,p);
    // Estimativa arquivada antes de incorporar laudos liberados neste instante.
    const before=current.x+offset;
    if(t%sample===0) {
      const s={t, release:t+delay, lab:real, pred:before,
        role:(t/sample)%2===0?"correção":"validação"};
      labs.push(s); queue.set(s.release,s);
    }
    const s=queue.get(t);
    if(s) {
      lastLab=s.lab;
      if(adjust && s.role==="correção") {
        const rawAtCollection=s.t===t?current.x:data[s.t].raw;
        offset+=.5*(s.lab-rawAtCollection-offset);
      }
    }
    const x=current.x+offset, y=mode==="laboratorio"?lastLab:x;
    // Integral incremental com saturação. Entrada em desvio; equilíbrio conhecido no início.
    if(mode!=="aberta") u=clip(u+.065*(SP-y),-4,4);
    data.push({t, real,raw:current.x,x,u,offset,lastLab,sp:SP});
    const d=t>=30?1.8:0;
    real+=.15*(SP+u+d-real);
    prior=SP+.85*(current.x-SP)+.15*u;
    p=.85**2*current.p+.12;
  }
  return {data,labs};
}
function metrics(sim, key) {
  const held=sim.labs.filter(s=>s.role==="validação" && s.release<N);
  const err=held.map(s=>(key==="raw"?sim.data[s.t].raw:s.pred)-s.lab);
  if(!err.length) return {n:0,bias:null,rmse:null};
  return {n:err.length,bias:err.reduce((a,b)=>a+b,0)/err.length,
    rmse:Math.sqrt(err.reduce((a,b)=>a+b*b,0)/err.length)};
}

export function montarInferencial(pai) {
  const painel = document.createElement("section");
  painel.className = "inf-lab";
  painel.innerHTML = `
  <h2>Estimativa de concentração</h2>
  <p>Simulação com dados fictícios.</p>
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
    <p>O objetivo é manter a concentração em 10%. O mesmo controlador tenta fazer isso de duas maneiras: usando o último laudo disponível ou a estimativa atual. Compare quanto a concentração se afasta de 10% em cada curva. O controlador não recebe diretamente o valor verdadeiro da simulação.</p>
    <div class="inf-comparacao"><div id="inf-loop"></div><div id="inf-action"></div></div><p id="inf-perf"></p>
    <details><summary>Hipóteses e unidades do modelo</summary>
      <p>O cálculo avança de minuto em minuto. A mudança no processo é de 1,8 ponto percentual e não é informada ao estimador. Os dois modos recebem a mesma mudança e o mesmo padrão de ruído do termômetro. Os campos da etapa 1 não alteram este cenário.</p>
      <p>Neste exemplo, o laboratório mede sem erro. Antes do primeiro laudo, o controle por laudo parte de 10%. Na avaliação da estimativa em malha aberta, os laudos alternam entre correção e validação. Na comparação em malha fechada, o controle por laudo usa todos os resultados liberados.</p>
    </details>
  </div>
  <p><a href="https://the-celestino.github.io/cntrlbench/assuntos/inferencial.html">Ler o estudo e abrir o notebook</a></p>`;
  pai.append(painel);
  const el = id => painel.querySelector("#inf-" + id);
  const fmt=(v,n=2)=>v.toLocaleString("pt-BR",{minimumFractionDigits:n,maximumFractionDigits:n});
  const palette=["#164769","#ab521c","#05786c","#543f8e"];
  const dashes=["","7 4","2 3","9 3 2 3"];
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
    el("single").textContent=`Previsão inicial: 10,00% · Pela temperatura sozinha: ${fmt(v.raw)}% · Combinando as duas: ${fmt(v.x)}%. A leitura tem peso de ${fmt(100*v.weight,1)}% neste cálculo.`;
  }
  function render(){
    if(!["delay","drift"].every(id=>el(id).value!==""&&el(id).validity.valid)){
      el("state").textContent="Cenário inválido. Use atraso inteiro de 0 a 40 min e desvio de −6 a +6 °C.";
      el("results").hidden=true;return;
    }
    const args=[el("delay").valueAsNumber,el("drift").valueAsNumber,el("adjust").checked];
    const open=run("aberta",...args), inf=run("inferencial",...args), lab=run("laboratorio",...args);
    graph("open","Concentração e amostras já liberadas","Concentração (%)",[
      series(open,"real","Real simulada"),series(open,"raw","Antes do ajuste de viés"),series(open,"x","Estimativa em uso"),
      {label:"Laudo na coleta",dots:true,points:open.labs.filter(s=>s.release<=120).map(s=>[s.t,s.lab])}]);
    const a=metrics(open,"raw"),b=metrics(open,"adjusted");
    el("score").textContent=`Comparação com ${b.n} laudos simulados reservados para conferência. Sem correção: erro médio ${fmt(a.bias)} pp; RMSE ${fmt(a.rmse)} pp. Com a opção escolhida: erro médio ${fmt(b.bias)} pp; RMSE ${fmt(b.rmse)} pp.`;
    el("samples").innerHTML=open.labs.map(s=>`<tr><td>${s.t}</td><td>${s.release}${s.release>120?" (pendente)":""}</td><td>${s.role}</td><td>${s.release>120?"—":fmt(s.lab)}</td><td>${fmt(s.pred)}</td></tr>`).join("");
    graph("loop","Concentração sob os dois modos de controle","Concentração (%)",[
      series(inf,"sp","Referência"),series(lab,"real","Real · controle por laudo"),series(inf,"real","Real · controle inferencial"),series(inf,"x","Estimativa usada no controle")]);
    graph("action","Ação aplicada pelo mesmo regulador","Comando (u.n.)",[
      series(lab,"u","Por laudo"),series(inf,"u","Por estimativa")]);
    const iae=s=>s.data.slice(0,-1).reduce((sum,r)=>sum+Math.abs(r.real-r.sp),0);
    el("perf").textContent=`Desvio acumulado em relação à meta de 10%: por laudo ${fmt(iae(lab))} pp·min; por estimativa ${fmt(iae(inf))} pp·min. O menor valor indica que, ao longo deste ensaio, a concentração ficou mais perto da meta.`;
    el("results").hidden=false;
    el("state").textContent=`Cenário calculado · atraso ${args[0]} min · desvio ${fmt(args[1],1)} °C · correção de viés ${args[2]?"ligada":"desligada"}.`;
  }
  ["temp","var"].forEach(id=>el(id).addEventListener("input",single));
  ["delay","drift","adjust"].forEach(id=>el(id).addEventListener("input",()=>{
    el("state").textContent="Parâmetros alterados. Clique em Simular cenário para atualizar.";el("results").hidden=true;
  }));
  el("run").addEventListener("click",render);
  el("reset").addEventListener("click",()=>{
    ["temp","var","delay","drift"].forEach(id=>el(id).value=el(id).defaultValue);
    el("adjust").checked=true;single();render();
  });
  single();render();
}
