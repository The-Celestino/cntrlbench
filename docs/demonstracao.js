const vitrine = document.querySelector("#ferramentas");
const tablist = vitrine.querySelector(".vitrine-tabs");
const botoes = Array.from(tablist.querySelectorAll("[data-demo]"));
const seletor = vitrine.querySelector("#seletor-amostra");
const amostras = Array.from(vitrine.querySelectorAll("[data-amostra]"));
const retorno = vitrine.querySelector("#retorno-ensaio");
tablist.setAttribute("role", "tablist");
tablist.setAttribute("aria-label", "Demonstrações");

for (const botao of botoes) {
  const id = "demo-" + botao.dataset.demo;
  const painel = vitrine.querySelector("#" + id);
  botao.id = "tab-" + id;
  botao.setAttribute("role", "tab");
  botao.setAttribute("aria-controls", id);
  painel.setAttribute("role", "tabpanel");
  painel.setAttribute("aria-labelledby", botao.id);
  painel.tabIndex = 0;
  botao.addEventListener("click", () => selecionar(botao));
}

function selecionar(ativo) {
  for (const botao of botoes) {
    const visivel = botao === ativo;
    botao.tabIndex = visivel ? 0 : -1;
    botao.setAttribute("aria-selected", String(visivel));
    document.getElementById(botao.getAttribute("aria-controls")).hidden = !visivel;
  }
}

tablist.addEventListener("keydown", evento => {
  const indice = botoes.indexOf(evento.target);
  if (indice < 0) return;
  const indices = {ArrowLeft: indice - 1, ArrowRight: indice + 1, Home: 0, End: botoes.length - 1};
  if (!Object.hasOwn(indices, evento.key)) return;
  evento.preventDefault();
  const proximo = botoes[(indices[evento.key] + botoes.length) % botoes.length];
  selecionar(proximo);
  proximo.focus();
});

function mostrarAmostra() {
  amostras.forEach(amostra => { amostra.hidden = amostra.dataset.amostra !== seletor.value; });
}
seletor.addEventListener("change", mostrarAmostra);
retorno.addEventListener("change", () => {
  vitrine.querySelector(".diagrama-retorno").classList.toggle("retorno-desligado", !retorno.checked);
});
vitrine.querySelector("[data-mostrar-ensaio]").addEventListener("click", evento => {
  if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
  evento.preventDefault();
  const ancora = evento.currentTarget.hash;
  if (location.hash !== ancora) history.pushState(null, "", ancora);
  document.querySelector(ancora).scrollIntoView();
  document.querySelector("#tempo-ensaio").focus({preventScroll: true});
});

selecionar(botoes[0]);
mostrarAmostra();
tablist.hidden = false;
seletor.closest("label").hidden = false;
retorno.closest("label").hidden = false;
