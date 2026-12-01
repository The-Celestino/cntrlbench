function abrirApoio() {
  if (location.hash !== "#instalacao") return;
  const instalacao = document.querySelector(".instalacao-inicio");
  instalacao.open = true;
  instalacao.scrollIntoView();
}

window.addEventListener("hashchange", abrirApoio);
abrirApoio();

const fases = document.querySelector(".caso-fases");
if (fases) {
  const momentos = [...fases.querySelectorAll("button")];
  const controleTempo = document.querySelector("#tempo-ensaio");
  controleTempo.addEventListener("amostra-ensaio", () => {
    for (const botao of momentos) {
      botao.setAttribute("aria-pressed", String(controleTempo.value === botao.dataset.tempo));
    }
  });
  fases.addEventListener("click", evento => {
    const botao = evento.target.closest("button");
    if (!botao) return;
    controleTempo.value = botao.dataset.tempo;
    controleTempo.dispatchEvent(new Event("input"));
  });
  fases.hidden = false;
}

const etapas = document.querySelector(".fluxo-etapas");
const abas = [...etapas.querySelectorAll("button")];
const horizontal = matchMedia("(max-width: 750px)");
etapas.setAttribute("role", "tablist");
function orientarAbas() {
  etapas.setAttribute("aria-orientation", horizontal.matches ? "horizontal" : "vertical");
}
horizontal.addEventListener("change", orientarAbas);
orientarAbas();

function mostrarEtapa(ativa) {
  for (const aba of abas) {
    const selecionada = aba === ativa;
    aba.tabIndex = selecionada ? 0 : -1;
    aba.setAttribute("aria-selected", String(selecionada));
    document.getElementById(aba.dataset.painel).hidden = !selecionada;
  }
}

for (const aba of abas) {
  const painel = document.getElementById(aba.dataset.painel);
  aba.id = "aba-" + painel.id;
  aba.setAttribute("role", "tab");
  aba.setAttribute("aria-controls", painel.id);
  painel.setAttribute("role", "tabpanel");
  painel.setAttribute("aria-labelledby", aba.id);
  painel.removeAttribute("aria-label");
  painel.tabIndex = 0;
  aba.addEventListener("click", () => mostrarEtapa(aba));
}

etapas.addEventListener("keydown", evento => {
  const indice = abas.indexOf(evento.target);
  if (indice < 0) return;
  const anterior = horizontal.matches ? "ArrowLeft" : "ArrowUp";
  const seguinte = horizontal.matches ? "ArrowRight" : "ArrowDown";
  const destinos = { [anterior]: indice - 1, [seguinte]: indice + 1, Home: 0, End: abas.length - 1 };
  if (!Object.hasOwn(destinos, evento.key)) return;
  evento.preventDefault();
  const novaAba = abas[(destinos[evento.key] + abas.length) % abas.length];
  mostrarEtapa(novaAba);
  novaAba.focus();
});

mostrarEtapa(abas.find(aba => "#" + aba.dataset.painel === location.hash) || abas[0]);
etapas.hidden = false;
