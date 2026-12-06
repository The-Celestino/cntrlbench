const sumario = Array.from(document.querySelectorAll(".indice-fixo a[href^='#']"));
const secoes = sumario.map(link => document.querySelector(link.hash));
let quadro = 0;

function acompanhar() {
  let selecionada = 0;
  for (let i = 0; i < secoes.length; i++) {
    if (secoes[i]?.getBoundingClientRect().top <= 100) selecionada = i;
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
if (copiar && navigator.clipboard && window.isSecureContext) {
  copiar.hidden = false;
  let temporizador;
  copiar.addEventListener("click", async () => {
    const estado = copiar.parentElement.querySelector("[role='status']");
    try {
      await navigator.clipboard.writeText(copiar.parentElement.querySelector("[data-fonte-equacao]").textContent);
      copiar.textContent = "Equação copiada";
      estado.textContent = "Equação copiada";
      estado.classList.add("visualmente-oculto");
      clearTimeout(temporizador);
      temporizador = setTimeout(() => { copiar.textContent = "Copiar LaTeX"; estado.textContent = ""; }, 1800);
    } catch {
      estado.textContent = "O navegador bloqueou a cópia. A fonte LaTeX está disponível acima.";
      estado.classList.remove("visualmente-oculto");
      copiar.parentElement.querySelector("[data-fonte-equacao]").hidden = false;
    }
  });
}

const regioes = document.querySelectorAll("[data-regiao-tabela], .formula-assunto");
function identificarRolagem() {
  for (const regiao of regioes) {
    if (regiao.scrollWidth > regiao.clientWidth + 1) {
      regiao.tabIndex = 0;
      if (regiao.hasAttribute("data-regiao-tabela")) regiao.setAttribute("role", "region");
    } else {
      regiao.removeAttribute("tabindex");
      if (regiao.hasAttribute("data-regiao-tabela")) regiao.removeAttribute("role");
    }
  }
}

function abrirAnexo() {
  const destino = document.getElementById(location.hash.slice(1));
  if (destino instanceof HTMLDetailsElement && !destino.open) {
    destino.open = true;
    destino.scrollIntoView();
  }
}

window.addEventListener("hashchange", abrirAnexo);
window.addEventListener("resize", identificarRolagem);
abrirAnexo();
identificarRolagem();

const abrirImpressao = () => window.print();
let imprimir = document.querySelector("[data-imprimir]");
const acoesEstudo = document.querySelector(".assunto-chamada");
if (!imprimir && acoesEstudo) {
  imprimir = document.createElement("button");
  imprimir.type = "button";
  imprimir.className = "assunto-imprimir";
  imprimir.setAttribute("data-imprimir", "");
  imprimir.textContent = "Imprimir ou salvar em PDF";
  (acoesEstudo.querySelector(".assunto-acoes-leitura") || acoesEstudo).append(imprimir);
}
if (imprimir) {
  imprimir.hidden = false;
  imprimir.addEventListener("click", abrirImpressao);
}
let detalhesFechados = [];
window.addEventListener("beforeprint", () => {
  detalhesFechados = Array.from(document.querySelectorAll("main details:not([open])"));
  detalhesFechados.forEach(elemento => { elemento.open = true; });
});
window.addEventListener("afterprint", () => {
  detalhesFechados.forEach(elemento => { elemento.open = false; });
  detalhesFechados = [];
});

const formulas = document.querySelectorAll("[data-tex]");
if (formulas.length) {
  try {
    const {renderizarFormula} = await import("./maker-matematica.js?v=latex1");
    for (const elemento of formulas) {
      try {
        const svg = renderizarFormula(elemento.dataset.tex);
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");
        elemento.replaceChildren(svg);
      } catch (erro) {
        console.warn("Equação mantida como texto.", elemento.dataset.tex, erro);
      }
    }
    identificarRolagem();
  } catch (erro) {
    console.warn("Equações exibidas como texto.", erro);
  }
}
