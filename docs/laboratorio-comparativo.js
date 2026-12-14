/* Painel comum aos laboratórios comparativos. Reutiliza os estilos do Seletivo. */
const fmt = (v,n=4) => Number(v).toLocaleString('pt-BR',{maximumFractionDigits:n});
const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cores = ['#965718','#17688c','#487547','#754273'];
function baixar(nome, texto, tipo){const url=URL.createObjectURL(new Blob([texto],{type:tipo}));const a=document.createElement('a');a.href=url;a.download=nome;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function campo([k,l,u,v,min,max,step,tipo]){if(tipo==='checkbox')return `<label class="sl-campo cb-opcao"><input name="${k}" type="checkbox" ${v?'checked':''}><span>${esc(l)}</span></label>`;return `<label class="sl-campo"><span class="sl-rotulo"><span>${esc(l)}</span><span class="sl-unidade">${esc(u)}</span></span><input name="${k}" type="number" value="${v}" min="${min}" max="${max}" step="${step}" required></label>`;}
function tabela(titulo,cols,linhas){return `<div class="sl-tabela"><table><caption>${esc(titulo)}</caption><thead><tr>${cols.map(x=>`<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>${linhas.map(l=>`<tr>${l.map((x,i)=>i===0?`<th scope="row">${esc(x)}</th>`:`<td>${esc(typeof x==='number'?fmt(x):x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;}
export function montarComparativo(el,c){
 if(!el)return ()=>{};
 const campos=c.grupos.flatMap(g=>g[1]), padrao=Object.fromEntries(campos.map(f=>[f[0],f[3]]));
 el.innerHTML=`<div class="sl-lab"><style>.cb-comparativo-grupos{grid-template-columns:minmax(0,1fr)}@container (min-width:520px){.cb-comparativo-grupos{grid-template-columns:repeat(2,minmax(0,1fr))}}@container (min-width:780px){.cb-comparativo-grupos{grid-template-columns:repeat(3,minmax(0,1fr))}}@container (min-width:1220px){.cb-comparativo-grupos{grid-template-columns:repeat(6,minmax(0,1fr))}}
@container (min-width:1220px){.cb-comparativo-grupos[data-lab="multivariavel"] > fieldset:nth-child(n+7){grid-column:span 2}}
.sl-lab .cb-opcao{display:flex;align-items:center;gap:.4rem;font-weight:650;font-size:.84rem}.sl-lab .cb-opcao input[type=checkbox]{appearance:auto;flex:0 0 auto;width:13px;height:13px;min-width:13px;min-height:0;margin:0;padding:0;accent-color:var(--sl-azul)}
.sl-lab :is([data-metricas],[data-sintonia]){min-width:0}
.sl-lab :is([data-metricas],[data-sintonia]) .sl-tabela{max-width:100%;overflow-x:auto}
.sl-lab .cb-comparativo-legenda{display:flex;flex-wrap:wrap;align-items:center;gap:.35rem 1.1rem;min-width:0;margin:.35rem 0 .5rem;padding:0;border:0;font-size:.85rem;line-height:1.4}
.sl-lab .cb-comparativo-legenda legend{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.sl-lab .cb-comparativo-legenda label{display:inline-flex;align-items:center;gap:.38rem;max-width:100%;min-width:0;margin:0;padding:0;cursor:pointer;color:var(--sl-texto);font-weight:400;white-space:normal}
.sl-lab .cb-comparativo-legenda input[type=checkbox]{appearance:auto;flex:0 0 auto;width:13px;height:13px;min-width:13px;min-height:0;margin:0;padding:0;accent-color:var(--sl-azul);cursor:pointer}
.sl-lab .cb-comparativo-legenda input[type=checkbox]:focus-visible{outline:2px solid var(--sl-azul);outline-offset:3px}
.sl-lab .cb-comparativo-legenda .cb-amostra{display:block;flex:0 0 1.7rem;width:1.7rem;height:10px;overflow:visible;pointer-events:none}
.sl-lab .cb-comparativo-legenda .cb-legenda-texto{display:inline;min-width:0;overflow-wrap:anywhere}
</style><form class="sl-controles"><h3>Parâmetros do ensaio</h3><div class="sl-topo"><label class="sl-campo"><span class="sl-rotulo">Ponto de partida</span><select data-cenario>${c.cenarios.map((s,i)=>`<option value="${i}">${esc(s[0])}</option>`).join('')}</select></label></div><div class="sl-grupos cb-comparativo-grupos" data-lab="${esc(c.id)}">${c.grupos.map(([nome,fs])=>`<fieldset class="sl-grupo"><legend>${esc(nome)}</legend>${fs.map(campo).join('')}</fieldset>`).join('')}</div><div data-sintonia></div><div class="sl-barra"><label class="sl-campo"><span class="sl-rotulo">Casos</span><select data-casos><option value="todos">${c.casos.map(x=>esc(x[1])).join(', ')}</option>${c.casos.map(([id,n])=>`<option value="${id}">${esc(n)}</option>`).join('')}</select></label><div class="sl-acoes"><button class="sl-botao" type="submit">Simular</button><button class="sl-botao sl-neutro" type="button" data-reset>Restaurar exemplo</button><button class="sl-botao sl-neutro" type="button" data-csv>Baixar CSV</button><button class="sl-botao sl-neutro" type="button" data-json>Baixar JSON</button></div></div><p class="sl-aviso" data-aviso role="status" hidden></p></form><div class="sl-resultados"><p class="sl-estado" data-estado role="status"></p><div class="sl-abas" role="group" aria-label="Gráficos"><button type="button" data-tab="todos" aria-pressed="true" aria-selected="true">Todas as curvas</button>${c.graficos.map((g,i)=>`<button type="button" data-tab="${i}" aria-pressed="false" aria-selected="false">${esc(g[0])}</button>`).join('')}</div><div class="sl-topo"><button class="sl-botao sl-neutro" type="button" data-play>Reproduzir</button><label class="sl-campo">Tempo do ensaio <input type="range" data-tempo min="0" max="1" value="1" aria-label="Tempo do ensaio"><span data-tempo-texto></span></label></div><div data-graficos class="sl-resultados"></div><div data-metricas></div><p class="sl-origem">${c.nota} <a href="${c.estudo}">Estudo completo</a> · <a href="${c.notebook}">Notebook</a></p></div></div>`;
 const $=s=>el.querySelector(s), form=$('form'), aviso=$('[data-aviso]'), estado=$('[data-estado]'), cursor=$('[data-tempo]'), play=$('[data-play]');
 if (c.lateral) form.parentElement.classList.add('cb-lateral');
 if (c.seletor) form.querySelector('h3').after(c.seletor);
 let rows=[], parametros={}, eixo=[], tab=c.abaInicial ?? 'todos', frame=0, graficos=[];
 function selecionarAba(id){
  tab=id;
  for (const botao of el.querySelectorAll('[data-tab]')) {
   const ativo=String(botao.dataset.tab===tab);
   botao.setAttribute('aria-selected',ativo);
   botao.setAttribute('aria-pressed',ativo);
  }
 }
 selecionarAba(tab);
 const valores=()=>Object.fromEntries(campos.map(([k])=>[k,form.elements[k].type==='checkbox'?Number(form.elements[k].checked):form.elements[k].valueAsNumber]));
 const erro=m=>{aviso.hidden=!m;aviso.textContent=m||'';};
 function parar(){if(frame)cancelAnimationFrame(frame);frame=0;play.textContent='Reproduzir';}
 function marcarSujo(){parar();rows=[];$('[data-graficos]').replaceChildren();$('[data-metricas]').replaceChildren();$('[data-csv]').disabled=$('[data-json]').disabled=true;play.disabled=cursor.disabled=true;estado.textContent='Parâmetros alterados. Clique em Simular para atualizar os resultados.';}
 function sintonia(){try{const box=$('[data-sintonia]'), aberto=box.querySelector('details')?.open;box.innerHTML=c.sintonia?c.sintonia(valores(),tabela):'';if(aberto&&box.querySelector('details'))box.querySelector('details').open=true;}catch{$('[data-sintonia]').textContent='Confira os parâmetros para calcular a sintonia.';}}
 function preset(){const p={...padrao,...c.cenarios[Number($('[data-cenario]').value)][1]};for(const [k,v] of Object.entries(p)){const f=form.elements[k];if(f.type==='checkbox')f.checked=Boolean(v);else f.value=v;}$('[data-casos]').value='todos';sintonia();executar();}
 function ler(i){if(!rows.length)return;cursor.value=i;const t=eixo[i].t;$('[data-tempo-texto]').textContent=`${fmt(t,2)} ${c.tempo}`;graficos.forEach(g=>g(i));}
 function desenhar(){
  parar();graficos=[];const area=$('[data-graficos]');area.replaceChildren();if(!rows.length)return;
  const casoSelecionado = $('[data-casos]').value;
  const painelAtivo = tab === 'todos' ? null : c.graficos[Number(tab)]?.[4]?.caso;
  if (painelAtivo && casoSelecionado !== 'todos' && casoSelecionado !== painelAtivo) selecionarAba(c.abaInicial ?? 'todos');
  c.graficos.forEach(([titulo,unidade,keys,ref,opcoes={}],ix)=>{
   const casos = opcoes.caso ? rows.filter(r => r.id === opcoes.caso) : rows;
   el.querySelector('[data-tab="'+ix+'"]').hidden = !casos.length;
   if (!casos.length || (tab !== 'todos' && Number(tab) !== ix)) return;
   const fig=document.createElement('figure');fig.className='sl-figura';const leg=document.createElement('fieldset');leg.className='sl-legenda cb-comparativo-legenda';const legend=document.createElement('legend');legend.textContent=`Curvas — ${titulo}`;leg.append(legend);const holder=document.createElement('div');holder.className='sl-grafico';const leitura=document.createElement('div');leitura.className='sl-estado';
   const curvas=[];
   const refs=Array.isArray(ref)?ref:ref?[['r','Referência']]:[];
   refs.forEach(([key,nome],j)=>curvas.push({nome,key,d:eixo,cor:['#52616e','#a13f43','#626262'][j%3],dash:['6 4','3 3','8 3'][j%3]}));
   const [real,medicao]=opcoes.compararMedicao ?? [];
   casos.forEach(r=>keys.forEach(([key,label],j)=>{
    if (key===medicao && r.dados.every(p=>p[real]===p[medicao])) return;
    curvas.push({nome:`${label ? label+' · ':''}${r.nome}`,key,d:r.dados,cor:cores[r.indice],dash:['','6 4','2 4'][j%3]});
   }));
   if (opcoes.limite) {
    const {nome, chave, campo} = opcoes.limite;
    const dados = chave ? casos[0].dados : eixo.map(p => ({t:p.t, limite:parametros[campo]}));
    curvas.push({nome, key:chave || 'limite', d:dados, cor:'#a13f43', dash:'7 4', limite:true});
   }
   const visible=curvas.map(()=>true), all=curvas.flatMap(v=>v.d.map(p=>p[v.key]));
   if (opcoes.escala === 'comando') {
    all.push(0,parametros.qmax);
    for (const r of rows) for (const {u,v,teto} of r.dados) all.push(u,v,teto);
   }
   let lo=opcoes.binario ? 0 : Math.min(...all),hi=opcoes.binario ? 1 : Math.max(...all);
   const margem=(hi-lo)*.07||Math.max(Math.abs(hi)*.05,.001);lo-=margem;hi+=margem;
   const largura = c.graficosCompactos ? 620 : 950;
   const end=eixo.at(-1).t||1, X=78,W=largura-108,B=248,Y=28,x=t=>X+t/end*W,y=v=>B-(v-lo)/(hi-lo)*(B-Y);
   const marcas = opcoes.binario ? [0, 1] : Array.from({length:5}, (_,j) => lo+(hi-lo)*j/4);
   const pontos = v => v.d.flatMap((p,i) => {
    const tx = x(p.t).toFixed(2);
    const atual = tx + ',' + y(p[v.key]).toFixed(2);
    return opcoes.binario && i > 0 ? [tx + ',' + y(v.d[i-1][v.key]).toFixed(2), atual] : [atual];
   }).join(' ');
   const teto = curvas.find(v => v.limite);
   const faixa = teto ? '<polygon data-faixa points="' + x(teto.d[0].t) + ',' + Y + ' '
     + pontos(teto) + ' ' + x(teto.d.at(-1).t) + ',' + Y + '" fill="#a13f431c"/>' : '';
   holder.innerHTML=`<svg viewBox="0 0 ${largura} 288" tabindex="0" role="img" aria-label="${esc(titulo)}; use as setas para consultar amostras"><rect x="${X}" y="${Y}" width="${W}" height="${B-Y}" fill="${c.graficosCompactos ? '#f3f7fa' : 'transparent'}"/>${faixa}<g class="sl-eixo">${marcas.map(v=>{return `<path class="sl-grade" d="M${X} ${y(v)}H${X+W}"/><text x="${X-8}" y="${y(v)+4}" text-anchor="end">${fmt(v,4)}</text>`;}).join('')}${Array.from({length:6},(_,j)=>`<text x="${x(end*j/5)}" y="267" text-anchor="middle">${fmt(end*j/5,1)}</text>`).join('')}<text x="${X+W/2}" y="285" text-anchor="middle">Tempo (${c.tempo})</text><text x="${X}" y="16">${esc(unidade)}</text></g><rect class="sl-moldura" x="${X}" y="${Y}" width="${W}" height="${B-Y}"/>${curvas.map((v,j)=>`<polyline data-curva="${j}" fill="none" stroke="${v.cor}" stroke-width="2" ${v.dash?`stroke-dasharray="${v.dash}"`:''} points="${pontos(v)}"/>`).join('')}<line class="sl-cursor" data-linha x1="${X}" x2="${X}" y1="${Y}" y2="${B}"/></svg>`;
   curvas.forEach((v,j)=>{
    const label=document.createElement('label');
    const cb=document.createElement('input');cb.type='checkbox';cb.checked=true;
    // A amostra usa exatamente a mesma cor e o mesmo tracejado da curva.
    const ns='http://www.w3.org/2000/svg', amostra=document.createElementNS(ns,'svg');
    amostra.setAttribute('class','cb-amostra');amostra.setAttribute('viewBox','0 0 28 10');amostra.setAttribute('aria-hidden','true');amostra.setAttribute('focusable','false');
    const linha=document.createElementNS(ns,'line');linha.setAttribute('x1','0');linha.setAttribute('x2','28');linha.setAttribute('y1','5');linha.setAttribute('y2','5');linha.setAttribute('stroke',v.cor);linha.setAttribute('stroke-width','2');if(v.dash)linha.setAttribute('stroke-dasharray',v.dash);amostra.append(linha);
    const text=document.createElement('span');text.className='cb-legenda-texto';text.textContent=v.nome;
    label.append(cb,amostra,text);leg.append(label);
    cb.addEventListener('change',()=>{visible[j]=cb.checked;holder.querySelector(`[data-curva="${j}"]`).style.display=cb.checked?'':'none';if(v.limite)holder.querySelector('[data-faixa]').style.display=cb.checked?'':'none';ler(Number(cursor.value));});
   });
   const svg=holder.querySelector('svg');
   const tooltip=c.graficosCompactos ? document.createElement('div') : null;
   if (tooltip) {
    tooltip.className='sl-leitura';
    tooltip.hidden=true;
    tooltip.setAttribute('aria-hidden','true');
    holder.classList.add('sl-tela');
    holder.append(tooltip);
    svg.addEventListener('pointerenter',()=>{tooltip.hidden=false;});
    svg.addEventListener('pointerleave',()=>{tooltip.hidden=true;});
   }
   function update(i){
    const t=eixo[i].t,l=svg.querySelector('[data-linha]');
    l.setAttribute('x1',x(t));l.setAttribute('x2',x(t));
    const linhas=[`Tempo: ${fmt(t,2)} ${c.tempo}`,...curvas.filter((_,j)=>visible[j]).map(v=>`${v.nome}: ${v.d[i]===undefined?'ensaio interrompido':fmt(v.d[i][v.key])}`)];
    leitura.textContent=linhas.join(' | ');
    if (tooltip) {
     const itens=linhas.map(texto=>{const linha=document.createElement('span');linha.textContent=texto;return linha;});
     tooltip.replaceChildren(...itens);
     tooltip.classList.toggle('sl-esquerda',t>end/2);
    }
   }
   svg.addEventListener('pointermove',e=>{const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const p=pt.matrixTransform(svg.getScreenCTM().inverse());parar();ler(Math.max(0,Math.min(eixo.length-1,Math.round((p.x-X)/W*(eixo.length-1)))));});svg.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();parar();ler(Math.max(0,Math.min(eixo.length-1,Number(cursor.value)+(e.key==='ArrowRight'?1:-1))));}});
   const h=document.createElement('h4');h.textContent=titulo;fig.append(h,leg,holder,leitura);
   if (opcoes.nota) {
    const legenda = document.createElement('figcaption');
    legenda.textContent = opcoes.nota;
    fig.append(legenda);
   }
   area.append(fig);graficos.push(update);
  });ler(Number(cursor.value));
 }
 function executar(){parar();erro('');if(!form.reportValidity())return;try{const p=valores();if(Object.values(p).some(x=>!Number.isFinite(x)))throw Error('Informe valores numéricos válidos.');c.validar?.(p);const sel=$('[data-casos]').value;const novos=c.casos.map(([id,nome],indice)=>({id,nome,indice})).filter(r=>sel==='todos'||r.id===sel).map(r=>({...r,...c.simular(r.id,p)}));if(novos.some(r=>!r.dados.length||r.dados.some(d=>Object.values(d).some(v=>typeof v==='number'&&!Number.isFinite(v)))||Object.values(r.metricas).some(v=>!Number.isFinite(v))))throw Error('Resultado não finito. Revise as condições do ensaio.');rows=novos;eixo=rows.reduce((a,b)=>a.dados.length>=b.dados.length?a:b).dados;parametros=p;sintonia();cursor.max=eixo.length-1;cursor.value=cursor.max;cursor.disabled=play.disabled=false;$('[data-csv]').disabled=$('[data-json]').disabled=false;estado.textContent=rows.some(r=>r.interrompido)?'Ensaio concluído com interrupção física em um ou mais casos. As curvas terminam no último ponto calculado.':'Ensaio concluído. Selecione as curvas nas legendas ou consulte as amostras pelo cursor.';$('[data-metricas]').innerHTML=tabela('Indicadores de desempenho',['Indicador',...rows.map(r=>r.nome)],c.metricas.map(([k,l])=>[l,...rows.map(r=>r.metricas[k])]));desenhar();}catch(e){rows=[];erro(e.message);estado.textContent='Ensaio não concluído.';$('[data-graficos]').replaceChildren();$('[data-metricas]').replaceChildren();cursor.disabled=play.disabled=$('[data-csv]').disabled=$('[data-json]').disabled=true;}}
 form.addEventListener('submit',e=>{e.preventDefault();executar();});form.addEventListener('input',e=>{if(e.target.matches('input[type=number],input[type=checkbox]')){marcarSujo();sintonia();}});$('[data-cenario]').addEventListener('change',preset);$('[data-reset]').addEventListener('click',preset);$('[data-casos]').addEventListener('change',executar);
 el.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{selecionarAba(b.dataset.tab);desenhar();}));cursor.addEventListener('input',()=>{parar();ler(Number(cursor.value));});play.addEventListener('click',()=>{if(frame){parar();return;}if(!rows.length)return;const max=Number(cursor.max),de=Number(cursor.value)===max?0:Number(cursor.value),inicio=performance.now();play.textContent='Pausar';const tick=t=>{const i=Math.min(max,de+Math.floor((t-inicio)*max/6000));ler(i);if(i<max)frame=requestAnimationFrame(tick);else parar();};frame=requestAnimationFrame(tick);});
 $('[data-csv]').addEventListener('click',()=>{if(!rows.length)return;const keys=Object.keys(rows[0].dados[0]);baixar(c.id+'.csv',['modo,'+keys.join(','),...rows.flatMap(r=>r.dados.map(d=>[r.id,...keys.map(k=>d[k])].join(',')))].join('\n'),'text/csv;charset=utf-8');});$('[data-json]').addEventListener('click',()=>{if(rows.length)baixar(c.id+'.json',JSON.stringify({parametros,unidade_tempo:c.tempo,casos:rows},null,2),'application/json');});preset();return ()=>{parar();el.replaceChildren();};
}
