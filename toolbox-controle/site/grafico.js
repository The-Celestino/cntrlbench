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

export function montarGraficos(pai, dados) {
  const grupos = new Map();
  for (const curva of dados.series) {
    const unidade = curva.unidade || "Valores";
    if (!grupos.has(unidade)) grupos.set(unidade, []);
    grupos.get(unidade).push(curva);
  }
  const observadores = [];
  for (const [unidade, curvas] of grupos) {
    const quadro = document.createElement("section");
    quadro.className = "grafico";
    const titulo = document.createElement("h3");
    titulo.textContent = unidade === "Valores" ? unidade : `Séries em ${unidade}`;
    const legenda = document.createElement("div");
    legenda.className = "legenda";
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role","img");
    canvas.setAttribute("aria-label", curvas.map(curva=>curva.nome).join(", "));
    canvas.tabIndex = 0;
    const leitura = document.createElement("div");
    leitura.className = "leitura";
    leitura.textContent = "Passe sobre o gráfico ou use as setas para ler os valores.";
    quadro.append(titulo,legenda,canvas,leitura);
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
        curva.valores.forEach((v,j) => {
          if (!Number.isFinite(v)) { pen=false; return; }
          if (pen) c.lineTo(x(tempo[j]),y(v)); else c.moveTo(x(tempo[j]),y(v));
          pen=true;
        });
        c.stroke();
      });
      if (indice !== null) {
        const pos=x(tempo[indice]);
        c.beginPath(); c.moveTo(pos,margens.t); c.lineTo(pos,margens.t+altura);
        c.strokeStyle="#0b3667"; c.lineWidth=1; c.stroke();
        leitura.textContent = [`${eixo}: ${formatar(tempo[indice])}`, ...curvas
          .filter((_,i)=>visiveis[i]).map(curva => `${curva.nome}: ${formatar(curva.valores[indice])}`)].join(" | ");
      }
    }
    canvas.addEventListener("pointermove", evento => {
      const {left,width} = canvas.getBoundingClientRect();
      const fracao = Math.max(0,Math.min(1,(evento.clientX-left-61)/(width-73)));
      indice = maisProximo(tempo,inicio+fracao*(fim-inicio));
      pintar();
    });
    canvas.addEventListener("keydown", evento => {
      if (!["ArrowLeft","ArrowRight"].includes(evento.key)) return;
      evento.preventDefault();
      indice = Math.min(tempo.length-1,Math.max(0,(indice ?? 0)+(evento.key==="ArrowRight" ? 1 : -1)));
      pintar();
    });
    const observador = new ResizeObserver(pintar);
    observador.observe(canvas);
    observadores.push(observador);
    pintar();
  }
  return () => observadores.forEach(observador=>observador.disconnect());
}

export function formatarMedida(valor) {
  if (typeof valor !== "number") return String(valor ?? "");
  if (valor !== 0 && Math.abs(valor) < .001) return valor.toExponential(3);
  return formatar(valor);
}
