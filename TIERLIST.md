# Vidua: tierlist de mejoras

Registro vivo de mejoras. Cada una entra con un nivel; al cerrarse pasa a **Hecho** con fecha y evidencia.

| Nivel | Significa |
|---|---|
| S | Rompe algo o bloquea publicar la versión actual |
| A | Siguiente tanda de trabajo |
| B | Funcionalidad para una versión posterior |
| C | Decisión de Miguel antes de tocar código |
| D | Cosmético |

## Tierlist

| Nivel | Mejora | Motivo | Área |
|---|---|---|---|
| S | Probar el detector con un usuario real | Solo se verificó la Demo; el flujo con la API (paginación, límite, errores 403) no se ha ejecutado | Detector |
| A | Evitar que se solapen las etiquetas alrededor del objetivo | En la Demo varios logins del anillo se pisan junto al nodo central | Grafo |
| A | Lista de cuentas usable con teclado | Las filas son `div` con clic; no se alcanzan con Tab ni Enter | Accesibilidad |
| A | Rendimiento con redes grandes | La repulsión es O(n²): con 300 reales + 80 de granja el grafo va pesado y la captura headless a veces no alcanza a pintar | Grafo |
| B | Tiempo en el simulador | Modelar días: follow, espera y unfollow, con una gráfica de seguidores | Simulador |
| B | Detector de churn | Guardar instantáneas de un usuario y comparar quién entró y salió | Detector |
| B | Cargar un CSV real en el simulador | Ver a qué estrategia se parece un análisis real | Simulador |
| B | Ajuste automático de pesos | Buscar los pesos de las señales que más aciertan en el simulador | Puntuación |
| B | Servir Geist desde el repo | Hoy carga de Google Fonts: depende de internet y avisa a Google de cada visita | Front |
| C | Separador del CSV: coma o punto y coma | El Excel en español de Colombia espera punto y coma | CSV |
| C | Renombrar la carpeta a Vidua y publicar | La carpeta sigue como "github fll"; GitHub Pages serviría las dos páginas tal cual | Repo |
| D | El símbolo ⌜⌟ de la leyenda | Depende de la fuente; podría dibujarse como mini SVG | Grafo |
| D | Etiquetas largas de métricas | "Seguidores falsos/cuenta" parte en dos líneas | Simulador |

## Hecho

| Fecha | Mejora | Evidencia |
|---|---|---|
| 2026-12-13 | Barras que muestran la suma: veredicto = perfil + vecinos + anillo; granja = por perfil + por red + escapadas | Capturas de Demo (34 + 15 + 20 = 69) y Mezclada (0 + 4 + 26 = 30); 11 tests pasan |
| 2026-12-13 | Primer commit y subida a GitHub, sin coautor | `git log` en miguelacaceresrios/vidua |
| 2026-12-13 | Banner con el título del proyecto y capturas con la estética nueva | `docs/banner.png`, `docs/detector.png`, `docs/camuflada.png`, `docs/escondida.png` |
| 2026-12-13 | Sliders propios: pista de 4px, tramo recorrido en negro, control redondo con foco visible (Edge/Chrome y Firefox) | Captura con la estrategia Escondida: los rellenos de 20 %, 30 % y 100 % coinciden y los botones de estrategia los actualizan |
| 2026-12-13 | Estética moderna fuera del grafo: Geist, blanco frío, métricas apiladas | Capturas headless de las dos páginas; 11 tests pasan |
| 2026-12-13 | Pantalla de instrumento: rejilla, rótulo y retícula en cuentas marcadas | Capturas del detector y del simulador |
| 2026-12-13 | Servidor con recarga en vivo (`tools/vivo.js`) | Un cambio de CSS llegó a la pestaña abierta |
| 2026-12-13 | Física del grafo estable | Con más de 20 aristas por nodo la simulación oscilaba; arreglado normalizando por grado y limitando la velocidad |
| 2026-12-13 | Simulador con 4 estrategias y explicación de lo que pasó | Tests: descarada ≥ 95 %, camuflada ≥ 70 %, escondida ≤ 20 % atrapadas |
| 2026-12-13 | Exportar CSV con protección contra fórmulas | Test de `csvCell` con `=HYPERLINK` |
