const cena = document.querySelector(".hero-bancada");
const ciclo = cena.querySelector(".hero-cena-ciclo");
if (ciclo && !document.querySelector(".nivel-demo")) {
  const pausa = ciclo.querySelector("[data-pausar-ciclo]");
  const reduzir = matchMedia("(prefers-reduced-motion: reduce)");
  function aplicarPreferencia() {
    pausa.hidden = reduzir.matches;
    ciclo.toggleAttribute("data-ciclo-ativo", !reduzir.matches);
  }
  pausa.addEventListener("click", () => {
    const pausado = ciclo.toggleAttribute("data-ciclo-pausado");
    pausa.textContent = pausado ? "Retomar animação" : "Pausar animação";
  });
  reduzir.addEventListener("change", aplicarPreferencia);
  aplicarPreferencia();
}
const movimento = matchMedia("(pointer: fine) and (hover: hover) and (prefers-reduced-motion: no-preference)");
cena.addEventListener("pointermove", evento => {
  if (!movimento.matches || evento.pointerType !== "mouse") return;
  const area = cena.getBoundingClientRect();
  const x = (evento.clientX - area.left) / area.width - .5;
  const y = (evento.clientY - area.top) / area.height - .5;
  cena.style.setProperty("--modelo-x", `${Math.round(x * 20)}px`);
  cena.style.setProperty("--modelo-y", `${Math.round(y * 14)}px`);
  cena.style.setProperty("--paisagem-x", `${Math.round(x * -12)}px`);
});

function centralizarCena() {
  for (const propriedade of ["--modelo-x", "--modelo-y", "--paisagem-x"]) cena.style.removeProperty(propriedade);
}
cena.addEventListener("pointerleave", centralizarCena);
movimento.addEventListener("change", () => { if (!movimento.matches) centralizarCena(); });
