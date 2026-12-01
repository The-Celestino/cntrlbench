function abrirApoio() {
  const id = location.hash.slice(1);
  if (id !== "instalacao" && id !== "materiais") return;
  const conteudo = document.getElementById(id);
  conteudo.closest("details").open = true;
  conteudo.parentElement.scrollIntoView();
}

window.addEventListener("hashchange", abrirApoio);
abrirApoio();
