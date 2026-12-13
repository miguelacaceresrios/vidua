"use strict";
// Servidor de desarrollo con recarga en vivo. Sin dependencias.
//   node tools/vivo.js            → http://127.0.0.1:4321
//   node tools/vivo.js 8080       → otro puerto
// Cambios en .css se aplican sin recargar (el grafo conserva su estado); en .html/.js recarga la página.
const http = require("http");
const fs = require("fs");
const path = require("path");

const RAIZ = path.resolve(__dirname, "..");
const PUERTO = Number(process.argv[2]) || 4321;
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".md": "text/plain; charset=utf-8",
};
const IGNORAR = /(^|[\\/])(\.git|node_modules|tools)([\\/]|$)|\.csv$/;

// Script que se inyecta en cada página HTML.
const CLIENTE = `<script>
(() => {
  const es = new EventSource("/__vivo");
  es.onmessage = e => {
    const f = e.data;
    if (f.endsWith(".css")) {
      for (const l of document.querySelectorAll('link[rel="stylesheet"]')) {
        const u = new URL(l.href); u.searchParams.set("v", Date.now()); l.href = u.href;
      }
      console.log("[vivo] estilos actualizados:", f);
    } else location.reload();
  };
  es.onerror = () => console.log("[vivo] sin conexión con el servidor");
})();
</script>`;

const clientes = new Set();

http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/__vivo") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(": conectado\n\n");
    clientes.add(res);
    req.on("close", () => clientes.delete(res));
    return;
  }
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const archivo = path.resolve(RAIZ, "." + rel);
  if (!archivo.startsWith(RAIZ + path.sep)) { res.writeHead(403).end("Prohibido"); return; } // evita salir de la carpeta
  fs.readFile(archivo, (err, buf) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No existe: " + rel); return; }
    const ext = path.extname(archivo).toLowerCase();
    res.writeHead(200, { "Content-Type": TIPOS[ext] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(ext === ".html" ? buf.toString("utf8").replace("</body>", CLIENTE + "\n</body>") : buf);
  });
}).listen(PUERTO, "127.0.0.1", () => {
  console.log(`Vidua en vivo → http://127.0.0.1:${PUERTO}/  (simulador: /simulador.html)`);
});

// Vigila la carpeta; agrupa ráfagas de eventos (los editores guardan en varios pasos).
let pendiente = null, ultimo = "";
fs.watch(RAIZ, { recursive: true }, (_ev, nombre) => {
  if (!nombre || IGNORAR.test(nombre)) return;
  ultimo = nombre.replace(/\\/g, "/");
  clearTimeout(pendiente);
  pendiente = setTimeout(() => {
    console.log("cambio:", ultimo, `→ ${clientes.size} pestaña(s)`);
    for (const c of clientes) c.write(`data: ${ultimo}\n\n`);
  }, 80);
});
