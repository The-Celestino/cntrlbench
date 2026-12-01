const janela = document.querySelector(".busca-rapida");
const abrirBusca = document.querySelector("[data-buscar]");
const entrada = janela.querySelector("input");
const resultados = janela.querySelector(".busca-resultados");
const contagem = janela.querySelector(".busca-contagem");
const raiz = new URL(janela.dataset.raiz, document.baseURI);
const normalizar = texto => texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
let itens = null;
let carregando = null;
let focoAnterior;

function listar() {
  const termos = normalizar(entrada.value).trim().split(/\s+/).filter(Boolean);
  const correspondencias = itens.filter(item => {
    const chave = normalizar([item.titulo, item.grupo, item.termos || ""].join(" "));
    return termos.every(termo => chave.includes(termo));
  });
  const visiveis = correspondencias.slice(0, 8);
  resultados.replaceChildren(...visiveis.map(item => {
    const link = document.createElement("a");
    link.href = new URL(item.url, raiz);
    link.textContent = item.titulo;
    const grupo = document.createElement("small");
    grupo.textContent = item.grupo;
    link.append(grupo);
    const linha = document.createElement("li");
    linha.append(link);
    return linha;
  }));
  contagem.textContent = correspondencias.length
    ? `${visiveis.length} de ${correspondencias.length} resultado(s)`
    : "Nenhum resultado para essa busca.";
}
async function abrir() {
  if (janela.open) return;
  focoAnterior = document.activeElement;
  janela.showModal();
  entrada.focus();
  if (!itens) {
    contagem.textContent = "Carregando assuntos…";
    try {
      carregando ||= fetch(new URL("indice-busca.json", raiz)).then(resposta => {
        if (!resposta.ok) throw new Error("Índice indisponível");
        return resposta.json();
      });
      itens = await carregando;
    } catch {
      carregando = null;
      contagem.textContent = "A busca está indisponível. Os assuntos continuam acessíveis pelo menu.";
      return;
    }
  }
  listar();
}
if (typeof janela.showModal === "function") {
  abrirBusca.hidden = false;
  abrirBusca.addEventListener("click", abrir);
  document.addEventListener("keydown", evento => {
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "k") {
      evento.preventDefault();
      abrir();
    }
  });
  entrada.addEventListener("input", () => { if (itens) listar(); });
  janela.addEventListener("close", () => focoAnterior?.focus());
  janela.addEventListener("keydown", evento => {
    const links = Array.from(resultados.querySelectorAll("a"));
    if (evento.key === "Enter" && document.activeElement === entrada && links[0]) {
      evento.preventDefault();
      links[0].click();
    }
    if (!links.length || !["ArrowDown", "ArrowUp"].includes(evento.key)) return;
    const indice = links.indexOf(document.activeElement);
    if (indice < 0 && document.activeElement !== entrada) return;
    evento.preventDefault();
    if (evento.key === "ArrowUp" && indice <= 0) entrada.focus();
    else links[Math.min(links.length - 1, indice + (evento.key === "ArrowDown" ? 1 : -1))].focus();
  });
  janela.addEventListener("click", evento => {
    if (evento.target.closest(".busca-resultados a")) janela.close();
  });
}
