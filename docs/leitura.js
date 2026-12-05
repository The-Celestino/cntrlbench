(async function iniciarLeitura() {
const sumario = Array.from(document.querySelectorAll(".indice-fixo a[href^='#']"));
const secoes = sumario.map(link => document.querySelector(link.hash));
let quadro = 0;

function acompanhar() {
  let selecionada = 0;
  for (let i = 0; i < secoes.length; i++) {
    if (secoes[i].getBoundingClientRect().top <= 100) selecionada = i;
  }
  sumario.forEach((link, indice) => {
    if (selecionada === indice) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
  quadro = 0;
}

window.addEventListener("scroll", () => {
  if (!quadro) quadro = requestAnimationFrame(acompanhar);
}, {passive: true});
window.addEventListener("resize", acompanhar);
acompanhar();

const copiar = document.querySelector("[data-copiar]");
if (copiar && navigator.clipboard && window.isSecureContext) {
  copiar.hidden = false;
  let temporizador;
  copiar.addEventListener("click", async () => {
    const estado = copiar.parentElement.querySelector("[role='status']");
    try {
      await navigator.clipboard.writeText(copiar.parentElement.querySelector("[data-fonte-equacao]").textContent);
      copiar.textContent = "Equação copiada";
      estado.textContent = "Equação copiada";
      estado.classList.add("visualmente-oculto");
      clearTimeout(temporizador);
      temporizador = setTimeout(() => { copiar.textContent = "Copiar LaTeX"; estado.textContent = ""; }, 1800);
    } catch {
      estado.textContent = "O navegador bloqueou a cópia. A fonte LaTeX está disponível acima.";
      estado.classList.remove("visualmente-oculto");
      copiar.parentElement.querySelector("[data-fonte-equacao]").hidden = false;
    }
  });
}

const regioes = document.querySelectorAll("[data-regiao-tabela], .formula-assunto");
function identificarRolagem() {
  for (const regiao of regioes) {
    if (regiao.scrollWidth > regiao.clientWidth + 1) {
      regiao.tabIndex = 0;
      if (regiao.hasAttribute("data-regiao-tabela")) regiao.setAttribute("role", "region");
    } else {
      regiao.removeAttribute("tabindex");
      if (regiao.hasAttribute("data-regiao-tabela")) regiao.removeAttribute("role");
    }
  }
}

function abrirAnexo() {
  const destino = document.getElementById(location.hash.slice(1));
  if (destino instanceof HTMLDetailsElement && !destino.open) {
    destino.open = true;
    destino.scrollIntoView();
  }
}

window.addEventListener("hashchange", abrirAnexo);
window.addEventListener("resize", identificarRolagem);
abrirAnexo();
identificarRolagem();

const formulas = document.querySelectorAll("[data-tex]");
if (formulas.length) {
  try {
    const {renderizarFormula} = await import("./maker-matematica.js?v=latex1");
    for (const elemento of formulas) {
      try {
        const svg = renderizarFormula(elemento.dataset.tex);
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");
        elemento.replaceChildren(svg);
      } catch (erro) {
        console.warn("Equação mantida como texto.", elemento.dataset.tex, erro);
      }
    }
    identificarRolagem();
  } catch (erro) {
    console.warn("Equações exibidas como texto.", erro);
  }
}

})();

if (document.getElementById("laboratorio-inferencial")) {
/* Modelo didático. Script clássico para funcionar também por file://. */
(function (root) {
  "use strict";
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
  const api={correct,run,metrics};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else root.InferencialModelo=api;
})(globalThis);

(() => {
  "use strict";
  const M=globalThis.InferencialModelo, el=id=>document.getElementById("inf-"+id);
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
    const v=M.correct(el("temp").valueAsNumber,el("var").valueAsNumber);
    el("single").textContent=`Previsão inicial: 10,00% · Pela temperatura sozinha: ${fmt(v.raw)}% · Combinando as duas: ${fmt(v.x)}%. A leitura tem peso de ${fmt(100*v.weight,1)}% neste cálculo.`;
  }
  function render(){
    if(!["delay","drift"].every(id=>el(id).value!==""&&el(id).validity.valid)){
      el("state").textContent="Cenário inválido. Use atraso inteiro de 0 a 40 min e desvio de −6 a +6 °C.";
      el("results").hidden=true;return;
    }
    const args=[el("delay").valueAsNumber,el("drift").valueAsNumber,el("adjust").checked];
    const open=M.run("aberta",...args), inf=M.run("inferencial",...args), lab=M.run("laboratorio",...args);
    graph("open","Concentração e amostras já liberadas","Concentração (%)",[
      series(open,"real","Real simulada"),series(open,"raw","Antes do ajuste de viés"),series(open,"x","Estimativa em uso"),
      {label:"Laudo na coleta",dots:true,points:open.labs.filter(s=>s.release<=120).map(s=>[s.t,s.lab])}]);
    const a=M.metrics(open,"raw"),b=M.metrics(open,"adjusted");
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
})();

}
