const campo = document.querySelector("#filtrar-assuntos");
const estado = document.querySelector("#busca-resultado");
const modulos = Array.from(document.querySelectorAll("[data-modulo]"));
const botoes = Array.from(document.querySelectorAll("[data-filtro]"));
const barra = document.querySelector(".modulos-nav");
const normalizar = valor => valor.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
const url = new URL(location.href);
let grupo = url.searchParams.get("modulo") || "";
if (!botoes.some(botao => botao.dataset.filtro === grupo)) grupo = "";
campo.value = url.searchParams.get("q") || "";
campo.closest(".busca").hidden = false;

function marcarFiltro() {
  const ativo = botoes.find(botao => botao.dataset.filtro === grupo);
  botoes.forEach(botao => {
    if (botao === ativo) botao.setAttribute("aria-current", "true");
    else botao.removeAttribute("aria-current");
  });
  barra.style.setProperty("--inicio-filtro", ativo.offsetLeft + "px");
  barra.style.setProperty("--largura-filtro", ativo.offsetWidth + "px");
}

function filtrar() {
  const termos = normalizar(campo.value).trim().split(/\s+/).filter(Boolean);
  let visiveis = 0;
  for (const modulo of modulos) {
    let dentro = 0;
    const canalVisivel = !grupo || modulo.id === "modulo-" + grupo;
    for (const item of modulo.querySelectorAll("[data-assunto]")) {
      const texto = normalizar(item.textContent);
      item.hidden = !canalVisivel || !termos.every(termo => texto.includes(termo));
      if (!item.hidden) dentro++;
    }
    modulo.hidden = dentro === 0;
    visiveis += dentro;
  }
  estado.textContent = visiveis === 0 ? "Nenhum assunto encontrado. Tente outro termo ou selecione Todos."
    : visiveis + (visiveis === 1 ? " assunto" : " assuntos");
  marcarFiltro();
}

function atualizarUrl() {
  const endereco = new URL(location.href);
  endereco.hash = "";
  for (const [chave, valor] of [["modulo", grupo], ["q", campo.value.trim()]]) {
    if (valor) endereco.searchParams.set(chave, valor);
    else endereco.searchParams.delete(chave);
  }
  history.replaceState(null, "", endereco);
}

barra.classList.add("com-filtro");
for (const botao of botoes) {
  botao.addEventListener("click", evento => {
    if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    grupo = botao.dataset.filtro;
    filtrar();
    atualizarUrl();
  });
}
campo.addEventListener("input", () => { filtrar(); atualizarUrl(); });
document.addEventListener("keydown", evento => {
  if (evento.key === "/" && !evento.ctrlKey && !evento.metaKey &&
      !evento.altKey && !evento.target.closest("input, textarea, select, [contenteditable]")) {
    evento.preventDefault();
    campo.focus();
  }
});
new ResizeObserver(marcarFiltro).observe(barra);
document.fonts.ready.then(marcarFiltro);
filtrar();
