const campo = document.querySelector("#filtrar-assuntos");
const estado = document.querySelector("#busca-resultado");
const modulos = Array.from(document.querySelectorAll("[data-modulo]"));
const normalizar = valor => valor.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
campo.closest(".busca").hidden = false;
campo.addEventListener("input", () => {
  const termos = normalizar(campo.value).trim().split(/\s+/).filter(Boolean);
  let visiveis = 0;
  for (const modulo of modulos) {
    let dentro = 0;
    for (const item of modulo.querySelectorAll("[data-assunto]")) {
      const texto = normalizar(item.textContent);
      item.hidden = !termos.every(termo => texto.includes(termo));
      if (!item.hidden) dentro++;
    }
    modulo.hidden = dentro === 0;
    visiveis += dentro;
  }
  estado.textContent = termos.length ? `${visiveis} assunto(s) encontrado(s).` : "";
});
