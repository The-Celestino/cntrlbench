const NS = "http://www.w3.org/2000/svg";

const icones = {
  inicio: "M3 11 12 4l9 7v9H3z M9 20v-6h6v6",
  conversor: "M4 7h15m-4-4 4 4-4 4 M20 17H5m4-4-4 4 4 4",
  inventario: "M3 6h7l2 2h9v12H3z M7 12h9m-9 4h6",
  editor: "m5 6 5 5-5 5m7 1h7",
  cascata: "M5 5h13v11H5z M8 8h7v5H8z M18 11h3v9H3",
  limite_cruzado: "M4 6h6l5 12h5M4 18h6l5-12h5",
  controle_razao: "M4 8h7M13 16h7M6 20 18 4",
  faixa_dividida: "M3 19h18M4 17l8-12m0 12 7-12",
  controle_faixa: "M3 12h6l6-6h6M9 12l6 6h6",
  feedforward: "M3 16h18M7 16V5h9v6m-3-3 3 3 3-3",
  smith: "M12 4a8 8 0 1 1-8 8m8-4v4l3 2M3 5v5h5",
  seletivo: "M3 5l10 7-10 7m10-7h8",
  inferencial: "M8 4h8m-6 0v6L5 18a1 1 0 0 0 1 2h12a1 1 0 0 0 1-2l-5-8V4m-6 11h8",
  identificacao: "M4 19h16M5 15c3-8 6-9 10-10m-8 8h.1m5-4h.1m5-4h.1",
  adaptativo: "M4 5h16l-8 16z M8 12h8 M17 17h4m-2-2v4",
  tanque_conico: "M4 5h16l-8 16z M8 12h8",
  reator_protec: "M7 8v10q5 3 10 0V8M7 8q5-3 10 0-5 3-10 0m5 0V3m-3 11h6",
  trocador_protec: "M3 6h14l3 4H6l-3 4h15m-3-3 3 3-3 3M4 6l3-3m-3 3 3 3",
  polos: "M4 12h16M12 4v16M6 6l4 4m0-4-4 4m8 4 4 4m0-4-4 4",
  observador: "M3 12c5-7 13-7 18 0-5 7-13 7-18 0z M12 10v4",
  lqr: "M4 18V5m0 13h16m-14-9 4 4 4-2 5 5",
  lqi: "M15 4h-2c-2 0-2 2-2 4l-1 8c0 2-1 4-3 4H5m3-8h6",
  mpc: "M4 19h16M5 14h4v-3h4V7h6m-3-3 3 3-3 3",
  robustez: "M5 5h14v7c0 4-3 7-7 8-4-1-7-4-7-8z M9 12l2 2 4-4",
  maker: "M3 5h6v6H3z M15 13h6v6h-6z M9 8h9v5",
  guia: "M4 5h6l2 2 2-2h6v14h-6l-2 1-2-1H4z M12 7v13",
  menu: "M4 5h16v14H4z M10 5v14m6-10-3 3 3 3",
  seta: "M4 12h15m-6-6 6 6-6 6",
};

function svgElemento(nome, atributos = {}) {
  const no = document.createElementNS(NS, nome);
  for (const [chave, valor] of Object.entries(atributos)) no.setAttribute(chave, valor);
  return no;
}

export function icone(nome) {
  const desenho = svgElemento("svg", {viewBox:"0 0 24 24", class:"icone", fill:"none", "aria-hidden":"true"});
  desenho.append(svgElemento("path", {d:icones[nome] || icones.inicio, stroke:"currentColor",
    "stroke-width":"1.65", "stroke-linecap":"round", "stroke-linejoin":"round"}));
  return desenho;
}

const sinais = {
  cascata: ["M28 73h54v-31h165v31h100", "M90 98v21h143V83 M139 83v19h44V83", "Malha externa", "Malha interna"],
  limite_cruzado: ["M30 105h84V40h90l69 65h72", "M30 40h84v65h90l69-65h72", "Ar disponível", "Combustível"],
  faixa_dividida: ["M31 43l132 61h178", "M31 104h132l178-61", "Água fria", "Vapor"],
  feedforward: ["M28 82h310 M68 82v-36h151v36", "M80 46h128", "Carga medida", "Comando combinado"],
  smith: ["M35 99h78V47h211", "M35 99h143V47h146", "Modelo sem atraso", "Saída medida"],
  seletivo: ["M30 42h154l75 42h82", "M30 106h154l75-22", "Pedido de produção", "Limite do processo"],
  identificacao: ["M30 100l33-6 19-22 18-8 19-15 28-1 32-8 36 3 37-11 59 5", "M30 103c50 0 75-65 167-65h119", "Amostras", "Modelo ajustado"],
  adaptativo: ["M116 35h132l-66 88z M181 24v25", "M141 69h82 M149 80h65", "Tanque cônico", "Ganhos variam com o nível"],
  tanque_conico: ["M116 35h132l-66 88z M181 24v25", "M141 69h82 M149 80h65", "Vazão de entrada", "Nível"],
  reator_protec: ["M120 54v58q65 26 130 0V54 M120 54q65-24 130 0-65 24-130 0 M185 24v56m-22 0h44", "M99 75v42q86 37 172 0V75h48 M44 75h55", "Reator agitado", "Camisa térmica"],
  trocador_protec: ["M30 54h308m-14-10 14 10-14 10", "M338 96H30m14-10-14 10 14 10 M60 30v90m245-90v90", "Escoamento no tubo", "Escoamento no casco"],
  polos: ["M41 75h295 M207 28v90", "M105 52l13 13m0-13-13 13m25 29 13 13m0-13-13 13m20-41 13 13m0-13-13 13", "Plano complexo", "Polos desejados"],
  observador: ["M26 35c86 0 131 48 228 48h89", "M26 111c99 0 118-28 228-28h89", "Estado", "Estimativa"],
  lqr: ["M28 35c72 0 85 70 181 70h133", "M28 65c63 0 88 40 181 40h133", "Nível", "Temperatura"],
  lqi: ["M30 100h49V45h264", "M30 100h49c32 0 33-53 78-55h186", "Referência de tensão", "Saída com integral"],
  mpc: ["M29 108c47 0 70-32 121-32", "M150 76c74-7 93-25 184-29 M150 76c65 0 124 8 184 12", "Medições", "Previsões"],
  robustez: ["M28 103c48 0 70-72 165-64h147", "M28 103c89 0 92-39 165-48h147", "Planta nominal", "Planta alterada"],
};

export function desenhoSinal(id) {
  const [principal, auxiliar, legenda, detalhe] = sinais[id] || sinais.mpc;
  const figura = document.createElement("figure");
  figura.className = "sinal-esquema";
  const desenho = svgElemento("svg", {viewBox:"0 0 370 142", "aria-hidden":"true", fill:"none"});
  for (let x = 25; x < 370; x += 32) desenho.append(svgElemento("path", {d:`M${x} 16v108`,class:"grade-sinal"}));
  for (const y of [28, 52, 76, 100, 124]) desenho.append(svgElemento("path", {d:`M22 ${y}h326`,class:"grade-sinal"}));
  desenho.append(svgElemento("path",{d:principal,class:"linha-sinal"}),
    svgElemento("path",{d:auxiliar,class:"linha-sinal auxiliar"}));
  const caption = document.createElement("figcaption");
  for (const rotulo of [legenda, detalhe]) {
    const item = document.createElement("span");
    item.textContent = rotulo;
    caption.append(item);
  }
  figura.append(desenho, caption);
  return figura;
}
