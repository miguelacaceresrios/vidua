# Registro de cambios

## 0.1.0 — 2026-12-13

Primera versión.

- **Detector:** analiza un usuario real con la API pública de GitHub (solo lectura), puntúa a sus vecinos con 7 señales y calcula la densidad del anillo comprobando par a par quién sigue a quién.
- **Simulador:** red sintética con una granja dentro; deslizadores de tamaño, densidad, camuflaje y anzuelos; cuatro estrategias típicas; matriz de aciertos y explicación de lo que pasó.
- Grafo de fuerzas interactivo compartido (zoom, mover, arrastrar, encuadre automático).
- Exportar CSV en las dos páginas, con protección contra inyección de fórmulas.
- Enlaces directos: `index.html#demo`, `simulador.html#camuflada`.
- Tests con `node --test`.
- Servidor de desarrollo con recarga en vivo: `node tools/vivo.js`.
