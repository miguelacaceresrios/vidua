"use strict";
// Ejecutar con:  node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const { scoreUser } = require("../src/puntuacion.js");
const { toCSV, csvCell } = require("../src/comun.js");
const V = require("../src/vidua.js");

const hace = dias => new Date(Date.now() - dias * 864e5).toISOString();
const promedio = (p, semillas = [1, 2, 3, 4, 5]) => {
  const t = { vp: 0, fn: 0, fp: 0 };
  for (const semilla of semillas) {
    const red = V.generarRed({ ...p, semilla });
    const m = V.medir(red, V.detectar(red));
    t.vp += m.vp; t.fn += m.fn; t.fp += m.fp;
  }
  return { recall: t.vp / (t.vp + t.fn), fp: t.fp / semillas.length };
};

test("puntuación: perfil de granja descarado puntúa alto", () => {
  const r = scoreUser({ followers: 4800, following: 5000, public_repos: 1, created_at: hace(40), bio: "F4F follow back" });
  assert.ok(r.score >= 90, `score ${r.score}`);
  assert.ok(r.signals.includes("bio-f4f"));
  assert.ok(r.signals.includes("espejo"));
});

test("puntuación: dev normal puntúa 0", () => {
  const r = scoreUser({ followers: 120, following: 40, public_repos: 35, created_at: hace(2000), bio: "Rust y café" });
  assert.equal(r.score, 0);
  assert.deepEqual(r.reasons, []);
});

test("puntuación: una sola franja de 'sigue a' por cuenta", () => {
  const r = scoreUser({ following: 6000 });
  assert.deepEqual(r.signals.filter(s => s.startsWith("sigue-")), ["sigue-5000"]);
});

test("simulador: la misma semilla da la misma red", () => {
  const a = V.generarRed({ semilla: 42 }), b = V.generarRed({ semilla: 42 });
  assert.deepEqual(a.aristas, b.aristas);
  assert.deepEqual(a.cuentas.map(u => u.following), b.cuentas.map(u => u.following));
});

test("simulador: los nombres no delatan a la granja", () => {
  const red = V.generarRed({ semilla: 3 });
  assert.ok(red.cuentas.every(u => /^cuenta-\d+$/.test(u.login)));
});

test("granja descarada: el detector la atrapa casi entera", () => {
  const m = promedio({ camuflaje: 0 });
  assert.ok(m.recall >= 0.95, `recall ${m.recall}`);
});

test("granja camuflada pero densa: la red la delata", () => {
  const m = promedio({ camuflaje: 1, densidad: 0.85 });
  assert.ok(m.recall >= 0.7, `recall ${m.recall}`);
});

test("granja camuflada y dispersa: se escapa, pero gana mucho menos", () => {
  const m = promedio({ camuflaje: 1, densidad: 0.2 });
  assert.ok(m.recall <= 0.2, `recall ${m.recall}`);
  const densa = V.medir(V.generarRed({ semilla: 1, densidad: 0.85 }), V.detectar(V.generarRed({ semilla: 1, densidad: 0.85 })));
  const dispersa = V.medir(V.generarRed({ semilla: 1, densidad: 0.2 }), V.detectar(V.generarRed({ semilla: 1, densidad: 0.2 })));
  assert.ok(dispersa.ganancia.anillo < densa.ganancia.anillo / 2);
});

test("falsas alarmas: pocas, y desaparecen sin cuentas 'activas'", () => {
  assert.ok(promedio({}).fp <= 3);
  assert.equal(promedio({ activos: 0 }).fp, 0);
});

test("umbral más alto: menos o igual de marcadas", () => {
  const red = V.generarRed({ semilla: 9, camuflaje: 0.5 });
  const bajo = V.detectar(red, 20).filter(d => d.marcada).length;
  const alto = V.detectar(red, 80).filter(d => d.marcada).length;
  assert.ok(alto <= bajo);
});

test("CSV: comillas, BOM y fórmulas neutralizadas", () => {
  assert.equal(csvCell('di "hola"'), '"di ""hola"""');
  assert.equal(csvCell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`);
  const csv = toCSV(["a", "b"], [[1, "x"]]);
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.includes('"a","b"\r\n"1","x"'));
});
