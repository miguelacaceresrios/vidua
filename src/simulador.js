"use strict";
// Interfaz del simulador: deslizadores → Vidua.generarRed → Vidua.detectar → grafo + métricas.
const $ = s => document.querySelector(s);

/* ---------------- Deslizadores ---------------- */
const pct = v => Math.round(v * 100) + "%";
const SLIDERS = {
  "sl-granja": [
    { id: "anillo",    nombre: "Cuentas en la granja", min: 5, max: 80, paso: 1, fmt: String,
      ayuda: "Cuántas cuentas falsas forman el anillo." },
    { id: "densidad",  nombre: "Densidad del anillo", min: 0, max: 1, paso: 0.05, fmt: pct,
      ayuda: "Probabilidad de que un miembro siga a otro. Alta = más seguidores falsos, pero más fácil de ver." },
    { id: "camuflaje", nombre: "Camuflaje del perfil", min: 0, max: 1, paso: 0.05, fmt: pct,
      ayuda: "0 = bio F4F, sigue a miles, cuenta nueva. 100 = perfil que parece real." },
    { id: "mezcla",    nombre: "Anzuelos a cuentas reales", min: 0, max: 1, paso: 0.05, fmt: pct,
      ayuda: "Cuánto sigue la granja a gente real para pescar follow-backs." },
  ],
  "sl-mundo": [
    { id: "organicas", nombre: "Cuentas reales", min: 50, max: 300, paso: 10, fmt: String, ayuda: "" },
    { id: "activos",   nombre: "Reales que siguen a todos", min: 0, max: 0.2, paso: 0.01, fmt: pct,
      ayuda: "Gente real que sigue a miles. Son la fuente típica de falsas alarmas." },
  ],
  "sl-detector": [
    { id: "umbral",    nombre: "Umbral para marcar", min: 10, max: 90, paso: 1, fmt: String,
      ayuda: "Más alto = menos falsas alarmas, pero se escapa más granja." },
  ],
};
const PRESETS = {
  descarada: { camuflaje: 0,   densidad: 0.85, mezcla: 0.3 },
  camuflada: { camuflaje: 1,   densidad: 0.85, mezcla: 0.3 },
  mezclada:  { camuflaje: 1,   densidad: 0.85, mezcla: 1 },
  escondida: { camuflaje: 1,   densidad: 0.2,  mezcla: 0.3 },
};

const params = { ...Vidua.DEFAULTS };
for (const [box, defs] of Object.entries(SLIDERS)) {
  for (const d of defs) {
    const valor = el("b", {}, d.fmt(params[d.id]));
    const input = el("input", { type: "range", min: d.min, max: d.max, step: d.paso, value: params[d.id], id: "p-" + d.id });
    // --p = porcentaje recorrido, para pintar el tramo lleno de la pista
    const relleno = () => input.style.setProperty("--p", ((input.value - d.min) / (d.max - d.min) * 100) + "%");
    relleno();
    input.addEventListener("input", () => {
      relleno();
      params[d.id] = Number(input.value); valor.textContent = d.fmt(params[d.id]);
      d.id === "umbral" ? reclasificar() : programar();
    });
    $("#" + box).append(el("div", { className: "slider" },
      el("label", { className: "top", htmlFor: "p-" + d.id, style: "margin:0" }, el("span", {}, d.nombre), valor),
      input, d.ayuda && el("div", { className: "hint" }, d.ayuda)));
  }
}
function setParam(id, v) {
  params[id] = v;
  const input = $("#p-" + id); input.value = v;
  input.dispatchEvent(new Event("input"));
}

/* ---------------- Grafo ---------------- */
let red = null, det = null;
const verdad = () => $("#verdad").checked;
const tipoArista = e => {
  const ga = e.a.u.granja, gb = e.b.u.granja;
  return ga && gb ? "anillo" : ga && !gb ? "anzuelo" : "normal";
};
const grafo = crearGrafo($("#graph"), {
  tip: $("#tip"),
  color: n => riskColor(n.d.score),
  radius: n => 4 + 1.3 * Math.log10(n.u.followers + 1),
  shape: n => verdad() && n.u.granja ? "square" : "circle",
  outline: n => n.d.marcada ? "#e9e6dc" : null,
  label: () => false,
  edgeStyle: e => {
    const t = tipoArista(e);
    if (!verdad()) return { color: "#8b949e", alpha: 0.22, len: t === "anillo" ? 60 : 100, k: t === "anillo" ? 0.02 : 0.01 };
    if (t === "anillo") return { color: "#e8543e", alpha: 0.35, len: 60, k: 0.02 };
    if (t === "anzuelo") return { color: "#dea03a", alpha: 0.35, len: 120, k: 0.005 };
    return { color: "#8b949e", alpha: 0.25, len: 100, k: 0.01 };
  },
  tipContent: n => [
    el("b", {}, n.login), verdad() ? el("span", { className: "tag" + (n.u.granja ? " granja" : "") }, n.u.granja ? "granja" : "real") : null, el("br"),
    `${fmt(n.u.followers)} seguidores · sigue a ${fmt(n.u.following)} · ${n.u.public_repos} repos`, el("br"),
    `Riesgo ${n.d.score} (perfil ${n.d.perfil} · red ${n.d.red})${n.d.marcada ? " · MARCADA" : ""}`,
    n.d.reasons.length ? el("div", { className: "muted" }, n.d.reasons.join(", ")) : null,
  ],
  onSelect: mostrarDetalle,
});

/* ---------------- Simular ---------------- */
let temporizador = 0;
function programar() { clearTimeout(temporizador); temporizador = setTimeout(simular, 120); }

function simular() {
  params.semilla = Math.max(1, parseInt($("#semilla").value, 10) || 1);
  red = Vidua.generarRed(params);
  det = Vidua.detectar(red, params.umbral);
  grafo.reset();
  red.cuentas.forEach((u, i) => grafo.addNode(u.login, { u, d: det[i] }));
  for (const [a, b] of red.aristas) grafo.addEdge(red.cuentas[a].login, red.cuentas[b].login);
  pintarPanel();
}
function reclasificar() {
  if (!red) return;
  det = Vidua.detectar(red, params.umbral);
  grafo.nodes.forEach(n => { n.d = det[n.u.i]; });
  pintarPanel();
}

/* ---------------- Panel ---------------- */
// Barra apilada de la granja: atrapadas por perfil + atrapadas por red + escapadas = total.
function barraGranja(total) {
  let perfil = 0, redes = 0;
  det.forEach(d => {
    if (!red.cuentas[d.i].granja || !d.marcada) return;
    d.perfil >= d.red ? perfil++ : redes++;
  });
  const partes = [
    { nombre: "Por perfil", n: perfil, color: "var(--text)" },
    { nombre: "Por red", n: redes, color: "#6b7079" },
    { nombre: "Escapadas", n: total - perfil - redes, color: "var(--line-2)" },
  ];
  const w = n => total ? n / total * 100 : 0;
  return el("div", {},
    el("div", { className: "bar", title: "Cuentas de la granja según qué las delató" },
      ...partes.map(p => el("div", { style: `width:${w(p.n)}%;background:${p.color}`, title: `${p.nombre}: ${p.n}` }))),
    el("div", { className: "suma" },
      ...partes.flatMap((p, i) => [i ? "+" : null,
        el("span", {}, el("i", { style: `background:${p.color}` }), p.nombre + " ", el("b", {}, String(p.n)))]),
      el("span", { className: "igual" }, "= ", el("b", {}, String(total)))));
}
function pintarPanel() {
  const m = Vidua.medir(red, det);
  const total = m.vp + m.fn;
  $("#resumen").replaceChildren(el("div", { className: "card" },
    el("div", { className: "verdict", style: "color:" + (m.recall >= 0.9 ? "var(--ok)" : m.recall >= 0.5 ? "var(--warn)" : "var(--bad)") },
      `Atrapó ${m.vp} de ${total} cuentas de la granja`),
    barraGranja(total),
    el("div", { className: "metrics" },
      el("span", {}, "Atrapadas", el("b", {}, Math.round(m.recall * 100) + "%")),
      el("span", {}, "Falsas alarmas", el("b", {}, String(m.fp))),
      el("span", {}, "Acierto al marcar", el("b", {}, Math.round(m.precision * 100) + "%")),
      el("span", {}, "Cuentas en total", el("b", {}, String(red.cuentas.length))),
      el("span", {}, "Seguidores falsos/cuenta", el("b", {}, m.ganancia.anillo.toFixed(1))),
      el("span", {}, "Reales enganchados/cuenta", el("b", {}, m.ganancia.reales.toFixed(1)))),
    el("table", { className: "matriz" },
      el("tr", {}, el("th", {}), el("th", {}, "Marcada"), el("th", {}, "No marcada")),
      el("tr", {}, el("th", {}, "Granja"), el("td", { className: "bien" }, String(m.vp)), el("td", { className: m.fn ? "mal" : "" }, String(m.fn))),
      el("tr", {}, el("th", {}, "Real"), el("td", { className: m.fp ? "mal" : "" }, String(m.fp)), el("td", { className: "bien" }, String(m.vn))))));

  $("#leccion").replaceChildren(...Vidua.leccion(params, m).map(t => el("li", {}, t)));

  const filas = Vidua.porSenal(red, det, SENALES).filter(s => s.granja || s.reales);
  const redG = det.filter(d => d.red >= 40 && red.cuentas[d.i].granja).length;
  const redR = det.filter(d => d.red >= 40 && !red.cuentas[d.i].granja).length;
  const nGranja = total, nReales = red.cuentas.length - total;
  const celda = (x, n) => el("td", {}, `${x}`, el("span", { className: "muted" }, ` /${n}`));
  $("#senales").replaceChildren(
    el("tr", {}, el("th", { style: "text-align:left" }, "Señal"), el("th", {}, "Granja"), el("th", {}, "Reales")),
    ...filas.map(s => el("tr", {}, el("td", { style: "text-align:left" }, s.nombre), celda(s.granja, nGranja), celda(s.reales, nReales))),
    el("tr", {}, el("td", { style: "text-align:left" }, "Círculo cerrado (red)"), celda(redG, nGranja), celda(redR, nReales)));

  pintarLista();
  mostrarDetalle(grafo.selected);
}

function pintarLista() {
  const filas = grafo.nodes.slice().sort((a, b) => b.d.score - a.d.score).slice(0, 40);
  $("#list").replaceChildren(...filas.map(n => {
    const row = el("div", { className: "acct" + (n === grafo.selected ? " sel" : ""), dataset: { login: n.login } },
      el("span", {}, n.login,
        verdad() ? el("span", { className: "tag" + (n.u.granja ? " granja" : "") }, n.u.granja ? "granja" : "real") : null,
        n.d.marcada ? el("span", { className: "tag" }, "marcada") : null),
      el("span", { className: "badge", style: "background:" + riskColor(n.d.score) }, String(n.d.score)),
      n.d.reasons.length ? el("span", { className: "why" }, n.d.reasons.join(" · ")) : null);
    row.onclick = () => grafo.select(n);
    return row;
  }));
}

function mostrarDetalle(n) {
  const box = $("#detail"); box.replaceChildren();
  if (n) {
    const u = n.u, d = n.d;
    box.append(el("div", { className: "card" },
      el("div", {}, el("b", {}, n.login), verdad() ? el("span", { className: "tag" + (u.granja ? " granja" : "") }, u.granja ? "granja" : "real") : null),
      el("div", { className: "metrics", style: "margin-top:6px" },
        el("span", {}, "Seguidores", el("b", {}, fmt(u.followers))), el("span", {}, "Sigue a", el("b", {}, fmt(u.following))),
        el("span", {}, "Repos", el("b", {}, String(u.public_repos))), el("span", {}, "Edad", el("b", {}, Math.round(daysOld(u.created_at)) + " días")),
        el("span", {}, "Perfil", el("b", {}, String(d.perfil))), el("span", {}, "Red", el("b", {}, String(d.red))),
        el("span", {}, "Mutuos", el("b", {}, String(d.mutuos))), el("span", {}, "Agrupamiento", el("b", {}, Math.round(d.agrupamiento * 100) + "%"))),
      u.bio && el("div", { className: "muted", style: "margin-top:6px;font-size:12px" }, "“" + u.bio + "”"),
      el("div", { style: "margin-top:6px;font-size:12.5px" }, `Riesgo ${d.score}/100 — ${d.reasons.join(", ") || "sin señales"}`)));
  }
  document.querySelectorAll(".acct").forEach(a => a.classList.toggle("sel", a.dataset.login === n?.login));
}

/* ---------------- CSV ---------------- */
function exportarCSV() {
  if (!red) return;
  const cols = ["login", "es_granja", "marcada", "riesgo", "perfil", "red", "mutuos", "agrupamiento", "motivos", "seguidores", "seguidos", "repos_publicos", "edad_dias", "bio"];
  const rows = red.cuentas.map((u, i) => {
    const d = det[i];
    return [u.login, u.granja ? "si" : "no", d.marcada ? "si" : "no", d.score, d.perfil, d.red, d.mutuos, d.agrupamiento.toFixed(2),
            d.reasons.join("; "), u.followers, u.following, u.public_repos, Math.round(daysOld(u.created_at)), u.bio];
  }).sort((a, b) => b[3] - a[3]);
  const p = params;
  descargarCSV(`vidua-sim-s${p.semilla}-cam${Math.round(p.camuflaje * 100)}-den${Math.round(p.densidad * 100)}-${sello()}.csv`, cols, rows);
}

/* ---------------- Eventos ---------------- */
$("#semilla").addEventListener("input", programar);
$("#otra").onclick = () => { $("#semilla").value = 1 + Math.floor(Math.random() * 99999); simular(); };
$("#verdad").addEventListener("change", () => { $("#ley-verdad").style.visibility = verdad() ? "" : "hidden"; pintarLista(); mostrarDetalle(grafo.selected); grafo.heat(0.3); });
$("#csv").onclick = exportarCSV;
document.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
  for (const [k, v] of Object.entries(PRESETS[b.dataset.preset])) setParam(k, v);
});
// enlace directo a una estrategia: simulador.html#camuflada
const inicial = PRESETS[location.hash.slice(1)];
if (inicial) for (const [k, v] of Object.entries(inicial)) { params[k] = v; $("#p-" + k).value = v; $("#p-" + k).dispatchEvent(new Event("input")); }
simular();
