"use strict";
// Motor del simulador. Genera una red social SINTÉTICA (ninguna cuenta real, nada sale a internet),
// mete dentro una granja de seguidores con la estrategia elegida y pasa el detector por encima.
// Sin DOM: lo usan simulador.js en el navegador y los tests en Node.
(function (root) {
  const { scoreUser } = typeof module !== "undefined" && module.exports ? require("./puntuacion.js") : root;

  // Generador pseudoaleatorio con semilla (mulberry32): la misma semilla da la misma red.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const DEFAULTS = {
    semilla: 7,
    organicas: 160,   // cuentas reales
    activos: 0.06,    // fracción de reales que siguen a muchísima gente (generan falsas alarmas)
    anillo: 30,       // cuentas de la granja
    densidad: 0.85,   // probabilidad de que un miembro siga a otro
    camuflaje: 0,     // 0 = perfiles descarados · 1 = perfiles que imitan a gente real
    mezcla: 0.3,      // cuánto siguen los de la granja a cuentas reales para "engancharlas"
    umbral: 45,       // puntuación final a partir de la que el detector marca la cuenta
  };

  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------------- Generación ---------------- */
  function generarRed(p) {
    p = { ...DEFAULTS, ...p };
    const r = rng(p.semilla);
    const entre = (a, b) => a + r() * (b - a);
    const ent = (a, b) => Math.floor(entre(a, b));
    const pareto = (min, alfa, tope) => Math.min(tope, Math.floor(min * Math.pow(1 - r(), -1 / alfa)));
    const hoy = Date.now(), iso = dias => new Date(hoy - dias * 864e5).toISOString();

    const cuentas = [];
    // Cuentas reales: la mayoría con pocos seguidores; unas pocas muy populares; algunas "activas" que siguen a todo el mundo.
    for (let i = 0; i < p.organicas; i++) {
      const activa = r() < p.activos;
      cuentas.push({
        granja: false, activa,
        followers: activa ? ent(300, 5000) : pareto(3, 1.1, 30000),
        following: activa ? ent(800, 4000) : pareto(2, 1.4, 600),
        public_repos: r() < 0.15 ? ent(0, 3) : ent(3, 80),
        created_at: iso(ent(60, 4200)),
        bio: r() < 0.015 ? "follow back :)" : "",
      });
    }
    // Granja: el camuflaje mezcla el perfil descarado con uno que parece real.
    const c = p.camuflaje;
    for (let i = 0; i < p.anillo; i++) {
      const sigueBase = ent(1500, 9000);
      const following = Math.round(lerp(sigueBase, ent(40, 450), c));
      const ratio = lerp(entre(0.85, 1.05), entre(0.25, 0.6), c);
      cuentas.push({
        granja: true, activa: false,
        followers: Math.round(following * ratio),
        following,
        public_repos: Math.round(lerp(ent(0, 3), ent(4, 30), c)),
        created_at: iso(Math.round(lerp(ent(20, 170), ent(300, 2200), c))),
        bio: r() < 0.6 * (1 - c) ? ["follow for follow", "F4F", "I follow back!", "sígueme y te sigo", "100% follow back"][ent(0, 5)] : "",
      });
    }
    // Barajar y poner nombres neutros: el nombre no delata quién es de la granja.
    for (let i = cuentas.length - 1; i > 0; i--) { const j = ent(0, i + 1); [cuentas[i], cuentas[j]] = [cuentas[j], cuentas[i]]; }
    const ancho = String(cuentas.length).length;
    cuentas.forEach((u, i) => { u.login = "cuenta-" + String(i + 1).padStart(ancho, "0"); u.i = i; });

    const reales = cuentas.filter(u => !u.granja), granja = cuentas.filter(u => u.granja);
    const aristas = new Set();
    const seguir = (a, b) => { if (a !== b) aristas.add(a.i + ">" + b.i); };

    // Reales: siguen a otros reales con preferencia por los populares; a veces les devuelven el follow.
    const pesoPop = reales.map(u => Math.log10(u.followers + 2));
    const totalPop = pesoPop.reduce((a, b) => a + b, 0);
    const elegirReal = () => { let x = r() * totalPop; for (let k = 0; k < reales.length; k++) { x -= pesoPop[k]; if (x <= 0) return reales[k]; } return reales[reales.length - 1]; };
    for (const u of reales) {
      const n = u.activa ? ent(6, 14) : ent(1, 5);
      for (let k = 0; k < n; k++) {
        const v = elegirReal(); seguir(u, v);
        if (r() < 0.25) seguir(v, u);
      }
    }
    // Anillo: cada miembro sigue a otro con probabilidad = densidad (el "follow for follow").
    for (const a of granja) for (const b of granja) if (a !== b && r() < p.densidad) seguir(a, b);
    // Mezcla: la granja sigue a reales para pescar follow-backs y parecer normal.
    const anzuelos = Math.round(p.mezcla * 12);
    for (const a of granja) for (let k = 0; k < anzuelos; k++) {
      const v = reales[ent(0, reales.length)]; seguir(a, v);
      if (r() < 0.3) seguir(v, a);
    }

    return { params: p, cuentas, aristas: [...aristas].map(k => k.split(">").map(Number)) };
  }

  /* ---------------- Detector ---------------- */
  // Combina dos miradas:
  //   perfil → las señales de puntuacion.js (lo que se ve abriendo la cuenta)
  //   red    → qué tan "cerrado" es su círculo de seguidores mutuos (coeficiente de agrupamiento)
  // final = 75 % de la mirada más alta + 25 % de la otra.
  function detectar(red, umbral = red.params.umbral) {
    const n = red.cuentas.length;
    const sigue = Array.from({ length: n }, () => new Set());
    for (const [a, b] of red.aristas) sigue[a].add(b);
    const mutuos = sigue.map((s, a) => [...s].filter(b => sigue[b].has(a)));
    const mutSet = mutuos.map(m => new Set(m));

    return red.cuentas.map((u, i) => {
      const perfil = scoreUser(u);
      const m = mutuos[i], k = m.length;
      let enlaces = 0;
      for (let x = 0; x < k; x++) for (let y = x + 1; y < k; y++) if (mutSet[m[x]].has(m[y])) enlaces++;
      const agrupamiento = k >= 2 ? enlaces / (k * (k - 1) / 2) : 0;
      const redScore = Math.round(agrupamiento * Math.min(1, k / 8) * 100);
      const alto = Math.max(perfil.score, redScore), bajo = Math.min(perfil.score, redScore);
      const final = Math.round(0.75 * alto + 0.25 * bajo);
      const reasons = [...perfil.reasons];
      if (redScore >= 40) reasons.push(`círculo cerrado: ${k} mutuos, ${Math.round(agrupamiento * 100)}% conectados entre sí`);
      return { i, perfil: perfil.score, signals: perfil.signals, red: redScore, mutuos: k, agrupamiento, score: final, reasons, marcada: final >= umbral };
    });
  }

  /* ---------------- Métricas ---------------- */
  function medir(red, det) {
    let vp = 0, fn = 0, fp = 0, vn = 0;
    det.forEach(d => {
      const g = red.cuentas[d.i].granja;
      if (g && d.marcada) vp++; else if (g) fn++; else if (d.marcada) fp++; else vn++;
    });
    const granja = red.cuentas.filter(u => u.granja);
    // Lo que gana la granja: seguidores recibidos desde el anillo y desde cuentas reales.
    const desdeAnillo = new Map(), desdeReales = new Map();
    for (const [a, b] of red.aristas) {
      const ua = red.cuentas[a], ub = red.cuentas[b];
      if (!ub.granja) continue;
      const m = ua.granja ? desdeAnillo : desdeReales;
      m.set(b, (m.get(b) || 0) + 1);
    }
    const prom = m => granja.length ? granja.reduce((s, u) => s + (m.get(u.i) || 0), 0) / granja.length : 0;
    return {
      vp, fn, fp, vn,
      recall: vp + fn ? vp / (vp + fn) : 1,            // de la granja, cuántas atrapó
      precision: vp + fp ? vp / (vp + fp) : 1,         // de las marcadas, cuántas eran granja
      ganancia: { anillo: prom(desdeAnillo), reales: prom(desdeReales) },
    };
  }

  // Cuántas cuentas de cada tipo dispara cada señal de perfil (para ver cuál deja de servir con el camuflaje).
  function porSenal(red, det, senales) {
    return senales.map(s => {
      let g = 0, o = 0;
      det.forEach(d => { if (d.signals.includes(s.id)) red.cuentas[d.i].granja ? g++ : o++; });
      return { id: s.id, nombre: s.nombre, granja: g, reales: o };
    });
  }

  // Frases que explican el resultado en lenguaje llano.
  function leccion(p, met) {
    const out = [];
    const pct = x => Math.round(x * 100) + "%";
    if (met.recall >= 0.9) out.push(`El detector atrapa el ${pct(met.recall)} de la granja.`);
    else if (met.recall >= 0.5) out.push(`Se le escapa parte de la granja: atrapa el ${pct(met.recall)}.`);
    else out.push(`La granja gana esta ronda: el detector solo atrapa el ${pct(met.recall)}.`);
    if (p.camuflaje >= 0.6 && p.densidad >= 0.5 && met.recall >= 0.7)
      out.push("El camuflaje engaña a las señales del perfil, pero la red los delata: se siguen casi todos entre sí.");
    if (p.camuflaje >= 0.6 && p.densidad < 0.5)
      out.push("Perfil camuflado y anillo disperso: así es como de verdad se esconden. Por eso GitHub tarda en limpiarlas.");
    if (p.camuflaje >= 0.6 && p.mezcla >= 0.7 && p.densidad >= 0.5 && met.recall < 0.7)
      out.push("Seguir a muchas cuentas reales diluye el círculo cerrado: la señal de red se debilita y la granja se camufla entre la multitud.");
    if (p.densidad < 0.3)
      out.push(`Con un anillo tan disperso cada cuenta falsa recibe solo ~${Math.round(met.ganancia.anillo)} seguidores del anillo: esconderse le cuesta su utilidad.`);
    else
      out.push(`Cada cuenta de la granja recibe ~${Math.round(met.ganancia.anillo)} seguidores del anillo y ~${Math.round(met.ganancia.reales)} de gente real que le devolvió el follow.`);
    if (met.fp > 0)
      out.push(`${met.fp} falsas alarmas: suelen ser cuentas reales que siguen a muchísima gente. Subir el umbral las quita, pero deja escapar más granja.`);
    return out;
  }

  const api = { rng, DEFAULTS, generarRed, detectar, medir, porSenal, leccion };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Vidua = api;
})(typeof window !== "undefined" ? window : globalThis);
