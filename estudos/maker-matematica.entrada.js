// Entrada do bundle do Maker, com mathjax-full@3.2.2 e esbuild@0.28.2.
// Resolva as dependências via npm e compile como ESM para browser com --bundle e --minify.
import { mathjax } from "mathjax-full/js/mathjax.js";
import { TeX } from "mathjax-full/js/input/tex.js";
import { SVG } from "mathjax-full/js/output/svg.js";
import { browserAdaptor } from "mathjax-full/js/adaptors/browserAdaptor.js";
import { RegisterHTMLHandler } from "mathjax-full/js/handlers/html.js";
import "mathjax-full/js/input/tex/ams/AmsConfiguration.js";

const adaptador = browserAdaptor();
RegisterHTMLHandler(adaptador);
const matematica = mathjax.document(document, {
  InputJax: new TeX({
    packages: ["base", "ams"],
    maxMacros: 200,
    maxBuffer: 2048,
    formatError: (_jax, erro) => { throw erro; },
  }),
  OutputJax: new SVG({ fontCache: "none" }),
});

export function renderizarFormula(tex) {
  const resultado = matematica.convert(tex, { display: true });
  const svg = resultado.querySelector("svg");
  if (!svg || svg.querySelector("[data-mjx-error]")) throw new Error("Verifique a sintaxe LaTeX.");
  return svg;
}
