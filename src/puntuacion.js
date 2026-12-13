"use strict";
// Señales de riesgo de un perfil. Las usan el detector (datos reales) y el simulador (datos sintéticos).
(function (root) {
  const daysOld = iso => iso ? (Date.now() - new Date(iso).getTime()) / 864e5 : Infinity;
  const fmt = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + "k" : String(n);

  const F4F_RE = /(f4f|follow\s*(4|for|x)\s*follow|follow\s*back|followback|i\s*follow\s*back|s[ií]gueme|seguime|te\s*sigo|sigo\s*de\s*vuelta|100%\s*follow)/i;

  // Cada señal: id, peso y prueba. `motivo` explica por qué saltó.
  const SENALES = [
    { id: "sigue-5000", peso: 35, nombre: "Sigue a 5000+",  prueba: u => u.following >= 5000, motivo: u => `sigue a ${fmt(u.following)}` },
    { id: "sigue-1000", peso: 25, nombre: "Sigue a 1000+",  prueba: u => u.following >= 1000 && u.following < 5000, motivo: u => `sigue a ${fmt(u.following)}` },
    { id: "sigue-500",  peso: 12, nombre: "Sigue a 500+",   prueba: u => u.following >= 500 && u.following < 1000, motivo: u => `sigue a ${fmt(u.following)}` },
    { id: "espejo",     peso: 20, nombre: "Seguidores ≈ seguidos",
      prueba: u => u.following >= 200 && u.followers >= 200 && Math.min(u.following, u.followers) / Math.max(u.following, u.followers) >= 0.8,
      motivo: () => "seguidores ≈ seguidos (espejo)" },
    { id: "sin-repos",  peso: 15, nombre: "Casi sin repos", prueba: u => u.following >= 300 && u.public_repos <= 2, motivo: u => `${u.public_repos} repos públicos` },
    { id: "nueva",      peso: 15, nombre: "Cuenta nueva",
      prueba: u => daysOld(u.created_at) < 180 && (u.following >= 300 || u.followers >= 300),
      motivo: u => `cuenta de ${Math.round(daysOld(u.created_at))} días` },
    { id: "bio-f4f",    peso: 25, nombre: "Bio pide follow-back", prueba: u => !!u.bio && F4F_RE.test(u.bio), motivo: () => "bio pide follow-back" },
  ];

  function scoreUser(raw) {
    const u = { followers: 0, following: 0, public_repos: 0, ...raw };
    const reasons = [], signals = [];
    let s = 0;
    for (const sg of SENALES) if (sg.prueba(u)) { s += sg.peso; reasons.push(sg.motivo(u)); signals.push(sg.id); }
    return { score: Math.min(100, s), reasons, signals };
  }

  // verde → ámbar → rojo; gris si no hay datos
  function riskColor(score) {
    if (score == null) return "#5d646a";
    const t = Math.max(0, Math.min(1, score / 100));
    const lerp = (a, b, k) => Math.round(a + (b - a) * k);
    const [c1, c2, k] = t < 0.5 ? [[86, 178, 118], [222, 160, 58], t * 2] : [[222, 160, 58], [232, 84, 62], (t - .5) * 2];
    return `rgb(${lerp(c1[0], c2[0], k)},${lerp(c1[1], c2[1], k)},${lerp(c1[2], c2[2], k)})`;
  }

  const api = { F4F_RE, SENALES, scoreUser, riskColor };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== "undefined" ? window : globalThis);
