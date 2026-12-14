const CORES = ["#52616e", "#1b4e86", "#965718", "#754273", "#875615", "#4c682c"];

const formatar = (valor, casas = 3) =>
  new Intl.NumberFormat("pt-BR", {maximumFractionDigits:casas}).format(valor);

function ajustar(canvas) {
  const {width, height} = canvas.getBoundingClientRect();
  const escala = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(width * escala));
  canvas.height = Math.max(1, Math.round(height * escala));
  const contexto = canvas.getContext("2d");
  contexto.scale(escala, escala);
  return {contexto, largura:width, altura:height};
}

function maisProximo(tempo, alvo) {
  let inicio = 0, fim = tempo.length - 1;
  while (inicio < fim) {
    const meio = Math.floor((inicio+fim)/2);
    if (tempo[meio] < alvo) inicio = meio + 1; else fim = meio;
  }
  return inicio && Math.abs(tempo[inicio-1]-alvo) < Math.abs(tempo[inicio]-alvo) ? inicio-1 : inicio;
}

export function montarGraficos(pai, dados, reproduzir = false, interativo = false) {
  const grupos = new Map();
  for (const curva of dados.series) {
    const unidade = curva.unidade || "Valores";
    const painel = curva.painel ? `${curva.painel} (${unidade})` : unidade;
    if (!grupos.has(painel)) grupos.set(painel, []);
    grupos.get(painel).push(curva);
  }
  const observadores = [];
  const atualizarGraficos = [];
  const ultimo = dados.tempo.length - 1;
  let amostra = ultimo;
  let quadroAnimacao = 0;
  if (reproduzir) {
    const controles = document.createElement("div");
    controles.className = "reproducao";
    const botao = document.createElement("button");
    botao.className = "botao neutro";
    botao.type = "button";
    botao.textContent = "Reproduzir";
    const cursor = document.createElement("input");
    cursor.type = "range";
    cursor.min = 0;
    cursor.max = ultimo;
    cursor.value = ultimo;
    cursor.setAttribute("aria-label", "Tempo do ensaio");
    const leitura = document.createElement("span");
    const reduzir = matchMedia("(prefers-reduced-motion: reduce)");
    botao.hidden = reduzir.matches;

    function mostrar(indice) {
      amostra = indice;
      cursor.value = indice;
      leitura.textContent = formatar(dados.tempo[indice], 1) + " " + (dados.unidade_tempo || "s");
      cursor.setAttribute("aria-valuetext", leitura.textContent);
      atualizarGraficos.forEach(pintar => pintar());
    }

    function parar() {
      cancelAnimationFrame(quadroAnimacao);
      quadroAnimacao = 0;
      botao.textContent = "Reproduzir";
    }

    cursor.addEventListener("input", () => {
      parar();
      mostrar(cursor.valueAsNumber);
    });
    botao.addEventListener("click", () => {
      if (quadroAnimacao) {
        parar();
        return;
      }
      const inicio = performance.now();
      const de = amostra === ultimo ? 0 : amostra;
      botao.textContent = "Pausar";
      mostrar(de);
      function avancar(agora) {
        const indice = Math.min(ultimo, de + Math.floor((agora - inicio) * ultimo / 6000));
        mostrar(indice);
        if (indice < ultimo) quadroAnimacao = requestAnimationFrame(avancar);
        else parar();
      }
      quadroAnimacao = requestAnimationFrame(avancar);
    });
    mostrar(ultimo);
    controles.append(botao, cursor, leitura);
    pai.append(controles);
  }
  for (const [painel, curvas] of grupos) {
    const quadro = document.createElement("section");
    quadro.className = "grafico";
    const titulo = document.createElement("h3");
    titulo.textContent = curvas[0].painel || painel === "Valores" ? painel : `Séries em ${painel}`;
    const legenda = document.createElement("div");
    legenda.className = "legenda";
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role","img");
    canvas.setAttribute("aria-label", curvas.map(curva=>curva.nome).join(", "));
    canvas.tabIndex = 0;
    const leitura = document.createElement("div");
    leitura.className = "leitura";
    leitura.textContent = "Passe o cursor sobre o gráfico ou use as setas para ler os valores.";
    const tooltip=interativo ? document.createElement("div") : null;
    quadro.append(titulo,legenda,canvas,leitura);
    if (tooltip) {
      const tela=document.createElement("div");
      tela.className="sl-tela";
      tooltip.className="sl-leitura";
      tooltip.hidden=true;
      tooltip.setAttribute("aria-hidden","true");
      canvas.before(tela);
      tela.append(canvas,tooltip);
    }
    pai.append(quadro);

    const visiveis = curvas.map(() => true);
    let indice = null;
    const tempo = dados.tempo;
    const inicio = tempo[0], fim = tempo.at(-1);
    const eixo = dados.eixo || `Tempo (${dados.unidade_tempo || "s"})`;
    curvas.forEach((curva, i) => {
      const rotulo = document.createElement("label");
      const caixa = document.createElement("input");
      caixa.type = "checkbox";
      caixa.checked = true;
      const ponto = document.createElement("span");
      ponto.style.color = CORES[i % CORES.length];
      ponto.textContent = "●";
      ponto.setAttribute("aria-hidden","true");
      rotulo.append(caixa,ponto,document.createTextNode(curva.nome));
      legenda.append(rotulo);
      caixa.addEventListener("change", () => { visiveis[i] = caixa.checked; pintar(); });
    });

    function pintar() {
      const {contexto:c, largura:w, altura:h} = ajustar(canvas);
      if (w < 100 || h < 60) return;
      const margens = {e:61, d:12, t:13, b:46};
      const largura = w-margens.e-margens.d;
      const altura = h-margens.t-margens.b;
      let min = Infinity, max = -Infinity;
      curvas.forEach((curva, i) => {
        if (!visiveis[i]) return;
        for (const valor of curva.valores) {
          if (Number.isFinite(valor)) { min=Math.min(min,valor); max=Math.max(max,valor); }
        }
      });
      if (!Number.isFinite(min)) { min=0; max=1; }
      const sobra = (max-min)*.06 || Math.max(1,Math.abs(min)*.1);
      min-=sobra; max+=sobra;
      const x = (t) => margens.e + (t-inicio)/(fim-inicio || 1)*largura;
      const y = (v) => margens.t + (max-v)/(max-min)*altura;
      c.font = "12px Consolas, monospace";
      c.lineWidth = 1;
      c.strokeStyle = "#d5e1eb";
      c.fillStyle = "#476078";
      c.textAlign = "right"; c.textBaseline = "middle";
      for (let i=0;i<=4;i++) {
        const valor=min+(max-min)*i/4, pos=y(valor);
        c.beginPath(); c.moveTo(margens.e,pos); c.lineTo(w-margens.d,pos); c.stroke();
        c.fillText(formatar(valor),margens.e-5,pos);
      }
      const intervalo = w<430 ? 3 : 5;
      c.textAlign = "center"; c.textBaseline="top";
      for (let i=0;i<=intervalo;i++) {
        const t=inicio+(fim-inicio)*i/intervalo, pos=x(t);
        c.beginPath(); c.moveTo(pos,margens.t); c.lineTo(pos,margens.t+altura); c.stroke();
        c.fillText(formatar(t),pos,margens.t+altura+6);
      }
      c.fillText(eixo,margens.e+largura/2,h-16);

      curvas.forEach((curva,i) => {
        if (!visiveis[i]) return;
        c.beginPath(); c.strokeStyle=CORES[i%CORES.length]; c.lineWidth=2;
        let pen=false;
        for (let j = 0; j <= amostra; j++) {
          const v = curva.valores[j];
          if (!Number.isFinite(v)) { pen=false; continue; }
          if (pen) c.lineTo(x(tempo[j]),y(v)); else c.moveTo(x(tempo[j]),y(v));
          pen=true;
        }
        c.stroke();
      });
      if (indice !== null) {
        const ponto = Math.min(amostra, indice);
        const pos=x(tempo[ponto]);
        c.beginPath(); c.moveTo(pos,margens.t); c.lineTo(pos,margens.t+altura);
        c.strokeStyle="#0b3667"; c.lineWidth=1; c.stroke();
        const valores = [`${eixo}: ${formatar(tempo[ponto])}`, ...curvas
          .filter((_,i)=>visiveis[i]).map(curva => `${curva.nome}: ${formatar(curva.valores[ponto])}${interativo && curva.unidade ? " "+curva.unidade : ""}`)];
        leitura.textContent = valores.join(" | ");
        if (tooltip) {
          tooltip.classList.toggle("sl-esquerda",pos>w/2);
          tooltip.replaceChildren(...valores.map(valor=>{
            const linha=document.createElement("span");
            linha.textContent=valor;
            return linha;
          }));
        }
      }
    }
    canvas.addEventListener("pointermove", evento => {
      const {left,width} = canvas.getBoundingClientRect();
      const fracao = Math.max(0,Math.min(1,(evento.clientX-left-61)/(width-73)));
      indice = maisProximo(tempo,inicio+fracao*(fim-inicio));
      if (tooltip) tooltip.hidden=false;
      pintar();
    });
    if (tooltip) canvas.addEventListener("pointerleave", () => { tooltip.hidden=true; });
    canvas.addEventListener("keydown", evento => {
      if (!["ArrowLeft","ArrowRight"].includes(evento.key)) return;
      evento.preventDefault();
      indice = Math.min(tempo.length-1,Math.max(0,(indice ?? 0)+(evento.key==="ArrowRight" ? 1 : -1)));
      pintar();
    });
    const observador = new ResizeObserver(pintar);
    observador.observe(canvas);
    observadores.push(observador);
    atualizarGraficos.push(pintar);
    pintar();
  }
  return () => {
    cancelAnimationFrame(quadroAnimacao);
    observadores.forEach(observador=>observador.disconnect());
  };
}

export function formatarMedida(valor) {
  if (typeof valor !== "number") return String(valor ?? "");
  if (valor !== 0 && Math.abs(valor) < .001) return valor.toExponential(3);
  return formatar(valor);
}
