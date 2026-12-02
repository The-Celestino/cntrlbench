import { gerarCsvTanque, instanteMudanca, simularTanque } from "./tanque-modelo.mjs?v=demo1";
import { desenharTanque } from "./tanque-grafico.mjs";

const painel = document.querySelector(".nivel-demo");
const acao = painel.querySelector("[data-reproduzir-nivel]");
const cenario = painel.querySelector("#cenario-nivel");
const cursor = painel.querySelector("#tempo-nivel");
const estado = painel.querySelector("#status-nivel");
const visores = [...painel.querySelectorAll("[data-visor-nivel]")];
const tanques = [...painel.querySelectorAll("[data-tanque-demo]")];
const telas = [...painel.querySelectorAll("[data-grafico-nivel]")];
const contextos = telas.map(tela => tela.getContext("2d"));
const reduzir = matchMedia("(prefers-reduced-motion: reduce)");
const decimal = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatar = valor => decimal.format(valor);
const legenda = {
  vazao: ["Abrir a saída extra", "A saída drena mais 55 L/min a partir do minuto 4.", "Saída extra aberta. Veja como o PI compensa a perda de líquido."],
  referencia: ["Elevar o nível desejado", "O nível desejado sobe de 50 para 70 cm no minuto 4.", "Novo alvo de 70 cm. Veja a válvula do PI abrir para elevar o nível."],
  limite: ["Testar válvula limitada", "O alvo sobe para 85 cm, com abertura máxima de 45%.", "Alvo de 85 cm. Com 45% de abertura, o tanque se aproxima de 72 cm."],
};
const cena = document.querySelector(".hero-cena-ciclo");
const pausaCiclo = cena.querySelector("[data-pausar-ciclo]");
let amostras = simularTanque(cenario.value);
let quadro = 0;
let animacao = 0;

function mostrar(indice = quadro) {
  quadro = indice;
  const linha = amostras[quadro];
  const tempo = `${formatar(linha.tempo)} min`;
  const textos = {
    tempo, nivelPI: `${formatar(linha.nivelPI * 100)} cm`, nivelFixo: `${formatar(linha.nivelFixo * 100)} cm`,
    aberturaPI: `${formatar(linha.aberturaPI * 100)}%`, aberturaFixa: `${formatar(linha.aberturaFixa * 100)}%`,
    iaePI: formatar(linha.erroPI * 100), iaeFixo: formatar(linha.erroFixo * 100),
  };
  for (const visor of visores) visor.textContent = textos[visor.dataset.visorNivel];
  for (const tanque of tanques) {
    const pi = tanque.dataset.tanqueDemo === "pi";
    const nivel = pi ? linha.nivelPI : linha.nivelFixo;
    const abertura = pi ? linha.aberturaPI : linha.aberturaFixa;
    tanque.style.setProperty("--altura-liquido", `${nivel * 100}%`);
    tanque.style.setProperty("--rotacao-ponteiro", `${abertura * 140 - 70}deg`);
    tanque.style.setProperty("--ritmo-entrada", `${2 - abertura * 1.2}s`);
    tanque.dataset.carga = String(cenario.value === "vazao" && linha.tempo >= instanteMudanca);
    tanque.dataset.saturado = String(pi && linha.saturou);
  }
  cursor.value = quadro;
  cursor.setAttribute("aria-valuetext", tempo);
  telas.forEach((tela, i) => desenharTanque(tela, contextos[i], amostras, quadro));
}

function definirAcao() {
  if (animacao) acao.textContent = "Pausar simulação";
  else if (quadro === amostras.length - 1) acao.textContent = "Repetir simulação";
  else if (quadro > 0) acao.textContent = "Continuar simulação";
  else acao.textContent = legenda[cenario.value][0];
  for (const tanque of tanques) tanque.dataset.rodando = String(Boolean(animacao));
}

function pausar() {
  cancelAnimationFrame(animacao);
  animacao = 0;
}

function concluir() {
  pausar();
  const final = amostras.at(-1);
  estado.textContent = `Após 30 min, o tanque com válvula fixa está em ${formatar(final.nivelFixo * 100)} cm e o tanque com PI está em ${formatar(final.nivelPI * 100)} cm.`;
  definirAcao();
}

function iniciar() {
  if (animacao) {
    pausar();
    estado.textContent = "Simulação pausada.";
    definirAcao();
    return;
  }
  const ultimo = amostras.length - 1;
  if (reduzir.matches) { mostrar(ultimo); concluir(); return; }
  if (quadro === ultimo) mostrar(0);
  const inicial = quadro;
  const inicio = performance.now();
  estado.textContent = amostras[quadro].tempo >= instanteMudanca ? legenda[cenario.value][2] : "Simulação iniciada. A mudança acontece no minuto 4.";
  const avancar = agora => {
    const proximo = Math.min(ultimo, inicial + Math.floor((agora - inicio) * ultimo / 10500));
    if (amostras[quadro].tempo < instanteMudanca && amostras[proximo].tempo >= instanteMudanca) estado.textContent = legenda[cenario.value][2];
    if (proximo !== quadro) mostrar(proximo);
    if (proximo === ultimo) concluir();
    else animacao = requestAnimationFrame(avancar);
  };
  animacao = requestAnimationFrame(avancar);
  definirAcao();
}

function reiniciar() {
  pausar();
  mostrar(0);
  definirAcao();
  estado.textContent = "Pronto. Os dois tanques estão em equilíbrio.";
}

function mostrarPreferencia() {
  pausaCiclo.hidden = reduzir.matches;
  cena.toggleAttribute("data-ciclo-ativo", !reduzir.matches);
  if (reduzir.matches && animacao) { mostrar(amostras.length - 1); concluir(); }
}

pausaCiclo.addEventListener("click", () => {
  const pausado = cena.toggleAttribute("data-ciclo-pausado");
  pausaCiclo.textContent = pausado ? "Retomar animação" : "Pausar animação";
});
reduzir.addEventListener("change", mostrarPreferencia);
mostrarPreferencia();

acao.addEventListener("click", iniciar);
cenario.addEventListener("change", () => {
  amostras = simularTanque(cenario.value);
  painel.querySelector("#detalhe-cenario").textContent = legenda[cenario.value][1];
  reiniciar();
});
cursor.addEventListener("input", () => {
  pausar();
  mostrar(cursor.valueAsNumber);
  definirAcao();
  if (quadro === amostras.length - 1) concluir();
  else estado.textContent = `Linha do tempo em ${formatar(amostras[quadro].tempo)} min.`;
});
painel.querySelector("#reiniciar-nivel").addEventListener("click", reiniciar);
painel.querySelector("#exportar-nivel").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([gerarCsvTanque(amostras)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `tanque-nivel-${cenario.value}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && animacao) { pausar(); definirAcao(); estado.textContent = "Simulação pausada."; }
});
const observador = new ResizeObserver(() => mostrar());
for (const tela of telas) observador.observe(tela);
painel.hidden = false;
mostrar(0);
