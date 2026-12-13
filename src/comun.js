"use strict";
// Utilidades compartidas. Funciona en el navegador (globales) y en Node (module.exports).
(function (root) {
  const fmt = n => n == null ? "?" : n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + "k" : String(n);
  const daysOld = iso => iso ? (Date.now() - new Date(iso).getTime()) / 864e5 : Infinity;

  // Crea un elemento con propiedades e hijos. Los textos van siempre como texto, nunca como HTML.
  function el(tag, props = {}, ...kids) {
    const x = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "style") x.style.cssText = v;
      else if (k === "dataset") Object.assign(x.dataset, v);
      else x[k] = v;
    }
    for (const c of kids) if (c != null && c !== false) x.append(c);
    return x;
  }

  // Celda CSV con comillas. Si empieza por = + - @ se antepone ' para que Excel no la ejecute como fórmula.
  function csvCell(v) {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""').replace(/\r?\n/g, " ") + '"';
  }
  const toCSV = (cols, rows) => "﻿" + [cols, ...rows].map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

  function descargarCSV(nombre, cols, rows) {
    const url = URL.createObjectURL(new Blob([toCSV(cols, rows)], { type: "text/csv;charset=utf-8" }));
    const a = el("a", { href: url, download: nombre });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const sello = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");

  const api = { fmt, daysOld, el, csvCell, toCSV, descargarCSV, sello };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== "undefined" ? window : globalThis);
