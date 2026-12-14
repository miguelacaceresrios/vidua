"use strict";
// Detector: lee la API pública de GitHub (solo GET), puntúa a los vecinos de un usuario
// y comprueba par a par si las cuentas sospechosas se siguen entre sí (densidad del anillo).
const $ = s => document.querySelector(s);

/* ---------------- API de GitHub ---------------- */
let token = "";
function headers() {
  const h = { "Accept": "application/vnd.github+json" };
  if (token) h["Authorization"] = "Bearer " + token;
  return h;
}
function noteRate(res) {
  const rem = res.headers.get("x-ratelimit-remaining"), lim = res.headers.get("x-ratelimit-limit");
  const reset = res.headers.get("x-ratelimit-reset");
  if (rem !== null) {
    const at = reset ? new Date(reset * 1000).toLocaleTimeString() : "";
    $("#rate").textContent = `API: ${rem}/${lim} restantes${at ? " · se renueva " + at : ""}`;
  }
  return rem;
}
function rateError(res, rem) {
  return new Error(rem === "0" ? "Límite de la API agotado. Espera a que se renueve o usa un token." : `GitHub rechazó la petición (${res.status}).`);
}
async function gh(path) {
  const res = await fetch("https://api.github.com" + path, { headers: headers() });
  const rem = noteRate(res);
  if (res.status === 404) return null;
  if (res.status === 401) throw new Error("Token inválido (401).");
  if (res.status === 403 || res.status === 429) throw rateError(res, rem);
  if (!res.ok) throw new Error(`Error ${res.status} en ${path}`);
  return res.json();
}
// 204 = a sigue a b · 404 = no
async function ghFollows(a, b) {
  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(a)}/following/${encodeURIComponent(b)}`, { headers: headers() });
  const rem = noteRate(res);
  if (res.status === 204) return true;
  if (res.status === 404) return false;
  if (res.status === 403 || res.status === 429) throw rateError(res, rem);
  throw new Error(`Error ${res.status} comprobando ${a}→${b}`);
}
async function ghList(path, pages, alive) {
  const out = [];
  for (let p = 1; p <= pages; p++) {
    const arr = await gh(`${path}?per_page=100&page=${p}`);
    if (!alive() || !arr) break;
    out.push(...arr.map(x => x.login));
    if (arr.length < 100) break;
  }
  return out;
}
async function inBatches(items, size, fn, alive) {
  for (let i = 0; i < items.length; i += size) {
    if (!alive()) return;
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

/* ---------------- Grafo ---------------- */
const grafo = crearGrafo($("#graph"), {
  tip: $("#tip"),
  color: n => n.isTarget ? "#e9e6dc" : riskColor(n.score),
  radius: n => n.isTarget ? 14 : 5 + 1.6 * Math.log10((n.data?.followers || 0) + 1),
  label: n => n.isTarget || (n.score ?? 0) >= 50,
  edgeStyle: e => e.kind === "ring"
    ? { color: "#e8543e", alpha: 0.7, len: 55, k: 0.03 }
    : e.kind === "peer"
      ? { color: "#8b949e", alpha: 0.35, len: 90, k: 0.01 }
      : { color: "#8b949e", alpha: 0.35, len: 150, k: 0.01 },
  tipContent: tipContent,
  onSelect: showDetail,
  onOpen: n => { if (!n.demo) window.open("https://github.com/" + encodeURIComponent(n.login), "_blank", "noopener"); },
});

function tipContent(n) {
  const d = n.data;
  const out = [el("b", {}, n.login), n.rel ? el("span", { className: "muted" }, " · " + n.rel) : null, el("br")];
  if (d) out.push(`${fmt(d.followers)} seguidores · sigue a ${fmt(d.following)} · ${d.public_repos} repos`, el("br"));
  if (n.score != null) out.push(`Riesgo ${n.score}/100${n.reasons.length ? ": " + n.reasons.join(", ") : ""}`);
  else if (!n.isTarget) out.push(el("span", { className: "muted" }, "sin analizar"));
  return out;
}

/* ---------------- Panel de resultados ---------------- */
function showDetail(n) {
  const box = $("#detail"); box.replaceChildren();
  if (n && !n.isTarget) {
    const d = n.data, age = d ? daysOld(d.created_at) : Infinity;
    box.append(el("div", { className: "card" },
      el("div", {}, el("b", {}, n.login), " ", el("span", { className: "muted" }, n.rel)),
      d && el("div", { className: "metrics", style: "margin-top:6px" },
        el("span", {}, "Seguidores", el("b", {}, fmt(d.followers))), el("span", {}, "Sigue a", el("b", {}, fmt(d.following))),
        el("span", {}, "Repos", el("b", {}, String(d.public_repos))), el("span", {}, "Edad", el("b", {}, isFinite(age) ? Math.round(age) + " días" : "?"))),
      d?.bio && el("div", { className: "muted", style: "margin-top:6px;font-size:12px" }, "“" + d.bio + "”"),
      el("div", { style: "margin-top:6px;font-size:12.5px" }, n.score != null ? `Riesgo ${n.score}/100 — ${n.reasons.join(", ") || "sin señales"}` : "Sin analizar"),
      !n.demo && el("a", { href: "https://github.com/" + encodeURIComponent(n.login), target: "_blank", rel: "noopener", style: "font-size:12px" }, "Abrir perfil ↗")));
  }
  document.querySelectorAll(".acct").forEach(a => a.classList.toggle("sel", a.dataset.login === n?.login));
}

function renderList() {
  const list = $("#list"); list.replaceChildren();
  const rows = grafo.nodes.filter(n => !n.isTarget && n.score != null).sort((a, b) => b.score - a.score);
  $("#listTitle").style.display = rows.length ? "" : "none";
  for (const n of rows) {
    const row = el("div", { className: "acct" + (n === grafo.selected ? " sel" : ""), dataset: { login: n.login } },
      el("span", {}, n.login, " ", el("span", { className: "muted", style: "font-size:11.5px" }, n.rel)),
      el("span", { className: "badge", style: "background:" + riskColor(n.score) }, String(n.score)),
      n.reasons.length ? el("span", { className: "why" }, n.reasons.join(" · ")) : null);
    row.onclick = () => grafo.select(n);
    list.append(row);
  }
}

// Veredicto: 40 % perfil propio, 35 % vecinos sospechosos, 25 % densidad del anillo.
function renderSummary(t, ringInfo, isDemo) {
  const own = scoreUser(t.data);
  const scored = grafo.nodes.filter(n => !n.isTarget && n.score != null);
  const susp = scored.filter(n => n.score >= 50).length;
  const share = scored.length ? susp / scored.length : 0;
  const density = ringInfo?.density ?? null;
  // las tres partes de la suma, ya ponderadas
  const partes = [
    { nombre: "Perfil", valor: 0.4 * own.score, op: 1 },
    { nombre: "Vecinos", valor: 0.35 * share * 100, op: 0.65 },
    { nombre: density == null ? "Anillo (estimado)" : "Anillo", valor: 0.25 * (density ?? share) * 100, op: 0.35 },
  ];
  const total = Math.round(partes.reduce((s, p) => s + p.valor, 0));
  const [label, color] = total >= 55 ? ["Patrón de granja de seguidores", "var(--bad)"]
                       : total >= 30 ? ["Señales mixtas", "var(--warn)"]
                       : ["Parece orgánico", "var(--ok)"];
  const d = t.data;
  $("#summary").replaceChildren(el("div", { className: "card" },
    el("div", { className: "muted", style: "font-size:12px" }, "@" + t.login, isDemo && el("span", { className: "tag demo" }, "datos de demo")),
    el("div", { className: "verdict", style: "color:" + color }, label),
    el("div", { className: "bar", title: "Cada tramo es una parte de la puntuación" },
      ...partes.map(p => el("div", { style: `width:${p.valor}%;background:${color};opacity:${p.op}`, title: `${p.nombre}: ${Math.round(p.valor)}` }))),
    el("div", { className: "suma" },
      ...partes.flatMap((p, i) => [i ? "+" : null,
        el("span", {}, el("i", { style: `background:${color};opacity:${p.op}` }), p.nombre + " ", el("b", {}, String(Math.round(p.valor))))]),
      el("span", { className: "igual" }, "= ", el("b", {}, String(total)))),
    el("div", { className: "metrics" },
      el("span", {}, "Puntuación", el("b", {}, total + "/100")),
      el("span", {}, "Perfil propio", el("b", {}, own.score + "/100")),
      el("span", {}, "Seguidores", el("b", {}, fmt(d.followers))),
      el("span", {}, "Sigue a", el("b", {}, fmt(d.following))),
      el("span", {}, "Vecinos sospechosos", el("b", {}, `${susp}/${scored.length}`)),
      el("span", {}, "Densidad anillo", el("b", {}, density == null ? "—" : Math.round(density * 100) + "%"))),
    own.reasons.length && el("div", { className: "muted", style: "font-size:12px;margin-top:6px" }, "Perfil: " + own.reasons.join(" · ")),
    ringInfo && el("div", { className: "muted", style: "font-size:12px;margin-top:6px" },
      `Se cruzaron ${ringInfo.k} cuentas sospechosas par a par: existen ${ringInfo.found} de ${ringInfo.pairs} relaciones posibles.`),
    el("div", { className: "muted", style: "font-size:11.5px;margin-top:8px" },
      "Heurística, no prueba: una cuenta popular de verdad también puede seguir a mucha gente. Míralo junto al grafo.")));
}

/* ---------------- CSV ---------------- */
let lastRun = null; // { target, demo }
function exportCSV() {
  if (!lastRun) return;
  const ringDeg = new Map();
  for (const e of grafo.edges) if (e.kind === "ring") for (const n of [e.a, e.b]) ringDeg.set(n.login, (ringDeg.get(n.login) || 0) + 1);
  const cols = ["login", "relacion", "riesgo", "motivos", "aristas_anillo", "seguidores", "seguidos", "repos_publicos", "edad_dias", "creada", "bio", "url"];
  const rows = grafo.nodes
    .filter(n => n.isTarget || n.score != null)
    .sort((a, b) => (b.isTarget - a.isTarget) || (b.score - a.score))
    .map(n => {
      const d = n.data || {}, sc = n.isTarget ? scoreUser(d) : n, age = daysOld(d.created_at);
      return [n.login, n.isTarget ? "objetivo" : n.rel, sc.score, sc.reasons.join("; "), ringDeg.get(n.login) || 0,
              d.followers, d.following, d.public_repos, isFinite(age) ? Math.round(age) : "", d.created_at ? d.created_at.slice(0, 10) : "",
              d.bio || "", n.demo ? "" : "https://github.com/" + n.login];
    });
  descargarCSV(`vidua-detector-${lastRun.target}${lastRun.demo ? "-demo" : ""}-${sello()}.csv`, cols, rows);
  log(`CSV exportado: ${rows.length} filas.`);
}

/* ---------------- Análisis ---------------- */
let runId = 0;
const log = msg => { const l = $("#log"); l.textContent += msg + "\n"; l.scrollTop = l.scrollHeight; };
const num = (id, lo, hi) => Math.max(lo, Math.min(hi, parseInt($(id).value, 10) || lo));

function updateBudget() {
  token = $("#token").value.trim();
  const pages = num("#pages", 1, 10), N = num("#sample", 5, 300), K = num("#ring", 0, 25);
  const cost = 1 + 2 * pages + N + K * (K - 1), limit = token ? 5000 : 60;
  const b = $("#budget");
  b.textContent = `Hasta ~${cost} peticiones (límite ${limit}/h ${token ? "con token" : "sin token"}).`;
  b.className = cost > limit ? "over" : "";
}

function setRunning(on) { $("#go").disabled = on; $("#demo").disabled = on; $("#stop").disabled = !on; }
function prepare() {
  grafo.reset(); lastRun = null; $("#csv").disabled = true;
  $("#log").textContent = ""; $("#list").replaceChildren(); $("#detail").replaceChildren(); $("#listTitle").style.display = "none";
  $("#empty").style.display = "none";
}
const target = () => grafo.nodes.find(n => n.isTarget);

async function analyze() {
  const login = $("#user").value.trim().replace(/^@/, "").replace(/^https?:\/\/github\.com\//, "").split("/")[0];
  if (!login) { $("#user").focus(); return; }
  token = $("#token").value.trim();
  const pages = num("#pages", 1, 10), N = num("#sample", 5, 300), K = num("#ring", 0, 25);
  const id = ++runId, alive = () => id === runId;
  prepare();
  $("#summary").replaceChildren(el("p", { className: "muted" }, "Analizando…"));
  setRunning(true);
  try {
    log(`Leyendo perfil de ${login}…`);
    const tdata = await gh(`/users/${encodeURIComponent(login)}`);
    if (!alive()) return;
    if (!tdata) throw new Error(`El usuario "${login}" no existe.`);
    const t = grafo.addNode(tdata.login, { isTarget: true, data: tdata });

    log(`Leyendo seguidores y seguidos (${pages} pág. de 100)…`);
    const followers = await ghList(`/users/${encodeURIComponent(t.login)}/followers`, pages, alive);
    const following = await ghList(`/users/${encodeURIComponent(t.login)}/following`, pages, alive);
    if (!alive()) return;
    const fSet = new Set(followers), gSet = new Set(following);
    const mutual = followers.filter(x => gSet.has(x));
    log(`${followers.length} seguidores, ${following.length} seguidos leídos, ${mutual.length} mutuos.`);

    // muestra: primero mutuos, luego seguidores, luego seguidos
    const order = [...new Set([...mutual, ...followers, ...following])].slice(0, N);
    for (const l of order) {
      grafo.addNode(l, { score: null, reasons: [], rel: fSet.has(l) && gSet.has(l) ? "mutuo" : fSet.has(l) ? "te sigue" : "lo sigues" });
      if (fSet.has(l)) grafo.addEdge(l, t.login, "tgt");
      if (gSet.has(l)) grafo.addEdge(t.login, l, "tgt");
    }

    log(`Puntuando ${order.length} cuentas…`);
    let done = 0;
    await inBatches(order, 6, async l => {
      const d = await gh(`/users/${encodeURIComponent(l)}`);
      if (!alive() || !d) return;
      Object.assign(grafo.byLogin.get(l), { data: d }, scoreUser(d));
      if (++done % 10 === 0) { log(`  ${done}/${order.length}`); renderList(); }
    }, alive);
    if (!alive()) return;
    renderList();

    let ringInfo = null;
    const cands = grafo.nodes.filter(n => !n.isTarget && (n.score ?? 0) >= 40).sort((a, b) => b.score - a.score).slice(0, K);
    if (K >= 2 && cands.length >= 2) {
      const pairs = [];
      for (const a of cands) for (const b of cands) if (a !== b) pairs.push([a.login, b.login]);
      log(`Cruzando ${cands.length} cuentas sospechosas (${pairs.length} comprobaciones)…`);
      let found = 0;
      await inBatches(pairs, 6, async ([a, b]) => {
        if (await ghFollows(a, b) && alive()) { found++; grafo.addEdge(a, b, "ring"); }
      }, alive);
      if (!alive()) return;
      ringInfo = { k: cands.length, pairs: pairs.length, found, density: found / pairs.length };
      log(`Densidad del anillo: ${Math.round(ringInfo.density * 100)}%.`);
    } else if (K >= 2) {
      log("Menos de 2 cuentas con riesgo ≥ 40: no se buscó anillo.");
    }
    renderSummary(t, ringInfo, false);
    log("Listo.");
  } catch (err) {
    if (!alive()) return;
    log("✖ " + err.message);
    const t = target();
    if (t?.data) { renderList(); renderSummary(t, null, false); }
    else $("#summary").replaceChildren(el("p", { style: "color:var(--bad)" }, err.message));
  } finally {
    if (alive()) {
      setRunning(false);
      const t = target();
      if (t?.data) { lastRun = { target: t.login, demo: false }; $("#csv").disabled = false; }
    }
  }
}

/* ---------------- Demo con datos inventados ---------------- */
function demo() {
  ++runId; prepare();
  log("Demo: datos inventados. Ninguna cuenta real.");
  const now = Date.now(), iso = days => new Date(now - days * 864e5).toISOString();
  const rnd = (a, b) => Math.floor(a + Math.random() * (b - a));
  const mk = (login, followers, following, repos, ageDays, bio = "") =>
    ({ login, followers, following, public_repos: repos, created_at: iso(ageDays), bio });

  const t = grafo.addNode("demo-objetivo", { isTarget: true, demo: true, data: mk("demo-objetivo", 4820, 4610, 3, 140, "Dev | F4F follow back garantizado") });
  const ring = [], legit = [];
  const bios = ["follow for follow", "I follow back!", "F4F", "sígueme y te sigo", "", "100% follow back"];
  for (let i = 1; i <= 16; i++) {
    const f = rnd(1500, 9000);
    ring.push(mk(`demo-anillo-${String(i).padStart(2, "0")}`, Math.round(f * (0.85 + Math.random() * .2)), f, rnd(0, 3), rnd(20, 170), bios[i % bios.length]));
  }
  for (let i = 1; i <= 22; i++) legit.push(mk(`demo-dev-${String(i).padStart(2, "0")}`, rnd(5, 900), rnd(3, 180), rnd(8, 70), rnd(400, 3500)));

  for (const u of ring) {
    grafo.addNode(u.login, { demo: true, data: u, rel: "mutuo", ...scoreUser(u) });
    grafo.addEdge(u.login, t.login, "tgt"); grafo.addEdge(t.login, u.login, "tgt");
  }
  for (const u of legit) {
    const rel = Math.random() < .7 ? "te sigue" : "lo sigues";
    grafo.addNode(u.login, { demo: true, data: u, rel, ...scoreUser(u) });
    if (rel === "te sigue") grafo.addEdge(u.login, t.login, "tgt"); else grafo.addEdge(t.login, u.login, "tgt");
  }
  const K = Math.min(12, ring.length); let found = 0;
  for (let i = 0; i < K; i++) for (let j = 0; j < K; j++)
    if (i !== j && Math.random() < 0.85) { found++; grafo.addEdge(ring[i].login, ring[j].login, "ring"); }
  for (let i = 0; i < 6; i++) { // unos pocos vínculos normales entre devs
    const a = legit[rnd(0, legit.length)].login, b = legit[rnd(0, legit.length)].login;
    if (a !== b) grafo.addEdge(a, b, "peer");
  }
  renderList();
  renderSummary(t, { k: K, pairs: K * (K - 1), found, density: found / (K * (K - 1)) }, true);
  lastRun = { target: t.login, demo: true }; $("#csv").disabled = false;
  log("Fíjate en el grupo rojo: se siguen casi todos entre sí.");
}

/* ---------------- Eventos ---------------- */
["#pages", "#sample", "#ring", "#token"].forEach(s => $(s).addEventListener("input", updateBudget));
updateBudget();
$("#go").onclick = analyze;
$("#user").addEventListener("keydown", e => { if (e.key === "Enter") analyze(); });
$("#stop").onclick = () => {
  ++runId; setRunning(false); log("Detenido.");
  const t = target();
  if (t?.data) { lastRun = { target: t.login, demo: false }; $("#csv").disabled = false; renderList(); }
};
$("#demo").onclick = demo;
$("#csv").onclick = exportCSV;
if (location.hash === "#demo") demo(); // enlace directo: index.html#demo
