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
if (navigator.clipboard && window.isSecureContext) {
  copiar.hidden = false;
  let temporizador;
  copiar.addEventListener("click", async () => {
    const estado = copiar.parentElement.querySelector("[role='status']");
    try {
      await navigator.clipboard.writeText(copiar.parentElement.querySelector("code").textContent);
      copiar.textContent = "Equação copiada";
      estado.textContent = "Equação copiada";
      clearTimeout(temporizador);
      temporizador = setTimeout(() => { copiar.textContent = "Copiar equação"; estado.textContent = ""; }, 1800);
    } catch {
      estado.textContent = "A cópia foi bloqueada pelo navegador. Selecione a equação para copiar.";
      estado.classList.remove("visualmente-oculto");
    }
  });
}
