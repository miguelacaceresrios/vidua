# Cómo funciona Vidua

Esta guía explica el proyecto de arriba abajo: primero qué es una granja de seguidores, después el stack y por último cada pieza del código y por qué está hecha así.

---

## 1. Qué es una granja de seguidores

Una granja de seguidores es un grupo de cuentas que se siguen entre sí para inflar sus números. Las webs y extensiones que las montan siguen casi siempre el mismo esquema:

1. **La red.** Una base de datos de gente que se registró. Al entrar aceptas seguir a otros miembros y ellos te siguen a ti ("follow for follow", F4F).
2. **El acceso a tu cuenta.** O te piden un token u OAuth con permiso `user:follow` y su servidor actúa en tu nombre, o una página o extensión aprieta el botón *Follow* usando tu sesión abierta en el navegador.
3. **El ciclo.** Te muestran una cola de usuarios, sigues a N, el sistema lo anota y tu nombre aparece en la cola de otros. Muchas usan *créditos*: ganas puntos siguiendo y los gastas en recibir seguidores. Algunas venden créditos, y ahí está el negocio.
4. **Follow y unfollow.** Las más agresivas dejan de seguir después de recibir el follow-back. El perfil termina con muchos seguidores y pocos seguidos.
5. **Esquivar límites.** Reparten las acciones en el tiempo, meten esperas aleatorias y rotan cuentas para no disparar los límites de GitHub.

Estas prácticas van contra las [políticas de uso aceptable de GitHub](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies) (inflado de métricas y actividad automatizada). Por eso Vidua **no automatiza follows**: el detector solo lee, y la "cara de la granja" es un simulador con cuentas inventadas.

**La idea clave:** para que la granja sirva, sus miembros tienen que seguirse mucho entre sí. Eso deja una huella en la red que es difícil de borrar sin que la granja pierda su utilidad. Todo el proyecto gira en torno a esa huella.

---

## 2. El stack

| Capa | Tecnología | Por qué |
|---|---|---|
| Páginas | HTML + CSS + JavaScript sin frameworks | Se abre con doble clic, sin build ni `npm install`. |
| Grafo | `<canvas>` 2D y una simulación de fuerzas propia | Sin librerías (d3, vis…): cabe en ~200 líneas y se entiende entera. |
| Datos reales | [API REST de GitHub](https://docs.github.com/en/rest) con `fetch` | La API permite peticiones desde el navegador (CORS), así que no hace falta servidor. |
| Aleatoriedad | Generador `mulberry32` con semilla | La misma semilla genera siempre la misma red: los resultados se pueden repetir. |
| Tests | `node --test` (incluido en Node 18+) | Sin dependencias. El motor del simulador no toca el DOM, así que corre en Node. |
| Desarrollo | `tools/vivo.js`: servidor Node con recarga en vivo | Guardas y la página se actualiza sola; el CSS cambia en caliente sin perder el estado del grafo. |
| Capturas | Microsoft Edge en modo *headless* | Las imágenes de `docs/` salen de la página real, no de un montaje. |

### Mapa de archivos

```
Vidua/
├─ index.html            Detector: la página
├─ simulador.html        Simulador: la página
├─ src/
│  ├─ estilos.css        Estilos compartidos
│  ├─ comun.js           Utilidades: formato de números, el(), CSV
│  ├─ puntuacion.js      Señales de riesgo de un perfil  ← el "cerebro" compartido
│  ├─ grafo.js           Grafo de fuerzas en canvas      ← la "vista" compartida
│  ├─ detector.js        Lógica del detector (API de GitHub)
│  ├─ vidua.js           Motor del simulador (sin DOM)
│  └─ simulador.js       Interfaz del simulador
├─ tools/vivo.js         Servidor de desarrollo con recarga en vivo
├─ tests/vidua.test.js   Tests con node --test
└─ docs/                 Esta guía, capturas, banner e ícono
```

### Quién usa a quién

```
index.html      →  comun.js + puntuacion.js + grafo.js + detector.js
simulador.html  →  comun.js + puntuacion.js + grafo.js + vidua.js + simulador.js
tests (Node)    →  comun.js + puntuacion.js + vidua.js
```

### Por dónde pasan los datos

```
Detector:   API de GitHub ─► detector.js ─► puntuacion.js ─► grafo.js · panel · CSV
Simulador:  deslizadores  ─► vidua.generarRed ─► vidua.detectar ─► grafo.js · panel · CSV
                                                  (usa puntuacion.js)
```

En palabras: **las dos páginas comparten la misma puntuación y el mismo grafo**. Lo que cambia es de dónde salen los datos. El detector los pide a GitHub; el simulador los inventa con `vidua.js`.

Los scripts se cargan con `<script src>` normales, no como módulos ES. Los módulos no funcionan al abrir el archivo con doble clic (`file://`), porque el navegador los bloquea por CORS. Por eso cada archivo se registra en `window` y, si lo carga Node, en `module.exports`.

---

## 3. El detector, paso a paso

Archivo: [`src/detector.js`](../src/detector.js).

| Paso | Petición | Coste |
|---|---|---|
| 1. Perfil del usuario | `GET /users/{usuario}` | 1 |
| 2. Seguidores y seguidos | `GET /users/{usuario}/followers` y `/following`, de 100 en 100 | 2 × páginas |
| 3. Detalle de cada vecino de la muestra | `GET /users/{vecino}` | 1 por vecino |
| 4. ¿A sigue a B? para las K cuentas más sospechosas | `GET /users/{a}/following/{b}` → 204 sí, 404 no | K × (K − 1) |

La muestra toma primero a los **mutuos** (te siguen y los sigues), luego a los seguidores y después a los seguidos, porque los mutuos son donde más se esconde el F4F.

Las peticiones van en tandas de 6 en paralelo. El panel muestra cuántas quedan según la cabecera `x-ratelimit-remaining`.

### Señales de perfil

Archivo: [`src/puntuacion.js`](../src/puntuacion.js). Cada señal suma puntos y el total se corta en 100.

| Señal | Puntos | Cuándo salta |
|---|---|---|
| Sigue a 5000+ | 35 | `following ≥ 5000` |
| Sigue a 1000+ | 25 | `1000 ≤ following < 5000` |
| Sigue a 500+ | 12 | `500 ≤ following < 1000` |
| Seguidores ≈ seguidos (espejo) | 20 | ambos ≥ 200 y el menor es ≥ 80 % del mayor |
| Casi sin repos | 15 | `following ≥ 300` y `repos ≤ 2` |
| Cuenta nueva | 15 | menos de 180 días y ≥ 300 seguidores o seguidos |
| Bio pide follow-back | 25 | la bio contiene "f4f", "follow back", "sígueme", "te sigo"… |

Ninguna señal prueba nada por sí sola: un dev activo de verdad puede seguir a 2000 personas. Por eso importa la parte de red.

### Densidad del anillo

Se toman las K cuentas con riesgo ≥ 40 y se comprueba cada pareja en los dos sentidos:

```
densidad = relaciones que existen / K × (K − 1)
```

En una comunidad normal, gente que no se conoce casi nunca se sigue entre sí: densidad baja. En una granja, cerca del 70–90 %. En el grafo se ve como un grupo rojo apretado.

### Veredicto

```
puntuación = 40 % perfil del usuario
           + 35 % proporción de vecinos con riesgo ≥ 50
           + 25 % densidad del anillo
```

≥ 55 → *Patrón de granja* · ≥ 30 → *Señales mixtas* · si no → *Parece orgánico*.

---

## 4. El simulador

Archivos: [`src/vidua.js`](../src/vidua.js) (motor) y [`src/simulador.js`](../src/simulador.js) (interfaz).

### Cómo se genera la red

- **Cuentas reales.** La mayoría tiene pocos seguidores y unas pocas son muy populares (distribución de Pareto, como en la vida real). Una fracción son "activas": gente real que sigue a miles. Siguen a otras cuentas reales eligiendo más a las populares y devuelven el follow el 25 % de las veces.
- **La granja.** Cada miembro sigue a cada otro con probabilidad = **densidad**. El **camuflaje** mezcla dos perfiles: el descarado (sigue a miles, espejo, sin repos, cuenta nueva, bio F4F) y uno que parece real. Con camuflaje 100 % no salta ninguna señal de perfil.
- **Anzuelos.** La granja sigue a cuentas reales al azar para pescar follow-backs (30 % de éxito) y parecer normal.
- **Nombres neutros.** Todo se baraja y se llama `cuenta-001`, `cuenta-002`… para que el nombre no delate a nadie.

### Cómo detecta

El detector del simulador combina dos miradas:

1. **Perfil:** las mismas señales de la tabla de arriba.
2. **Red:** el *coeficiente de agrupamiento* de sus seguidores mutuos. De todos tus mutuos, ¿qué fracción de parejas se siguen también entre sí? En una granja, casi todas. Se multiplica por `min(1, mutuos / 8)` para que tener solo 2 mutuos que se conocen no cuente como anillo.

```
final = 75 % de la mirada más alta + 25 % de la otra
marcada si final ≥ umbral
```

Se combinan así para que una sola mirada muy clara baste para marcar, sin ignorar la otra.

### Qué se mide

|  | Marcada | No marcada |
|---|---|---|
| **Granja** | atrapada ✔ | se escapó ✘ |
| **Real** | falsa alarma ✘ | bien ✔ |

- **Atrapadas** (*recall*): de la granja, qué porcentaje marcó.
- **Acierto al marcar** (*precisión*): de lo que marcó, qué porcentaje era granja.
- **Seguidores falsos por cuenta:** cuánto le rinde la granja a cada miembro. Así se ve el costo de esconderse.

### Lo que enseña (semillas 1–5, valores por defecto)

| Estrategia | Atrapadas | Seguidores falsos por cuenta |
|---|---|---|
| Descarada | 100 % | ~25 |
| Camuflada | ~85 % | ~25 |
| Mezclada | ~27 % | ~25 |
| Escondida (camuflada + anillo disperso) | 0 % | ~7 |

![Estrategia escondida: el detector no ve nada, pero la granja casi no da seguidores](escondida.png)

La conclusión es la carrera armamentista: **la granja puede esconderse, pero cuanto mejor se esconde, menos seguidores da.** Por eso las granjas reales casi nunca están del todo escondidas, y por eso GitHub las encuentra igual, aunque tarde.

Las falsas alarmas casi siempre son las cuentas reales "activas". Subir el umbral las elimina, pero deja escapar más granja: ese es el equilibrio que cualquier sistema de moderación tiene que elegir.

---

## 5. El grafo de fuerzas

Archivo: [`src/grafo.js`](../src/grafo.js). Cada cuadro (60 por segundo) aplica tres fuerzas:

1. **Repulsión.** Cada par de nodos se empuja con fuerza `2400 / distancia²`, para que no se amontonen.
2. **Resortes.** Cada arista tira de sus dos extremos hacia una longitud ideal. Las aristas del anillo son cortas y fuertes, y por eso la granja se agrupa sola.
3. **Gravedad.** Un tirón suave hacia el centro para que nada se escape.

Todo se multiplica por `alpha`, que empieza en 1 y baja un 0,8 % por cuadro: el grafo se mueve mucho al principio y luego se queda quieto. Al arrastrar un nodo, `alpha` sube un poco para que el resto se reacomode.

**Un detalle que costó un bug:** un nodo del anillo puede tener más de 20 aristas, y con 20 resortes tirando a la vez la simulación oscilaba hasta que el grafo salía disparado de la pantalla. La solución es la misma que usa d3: dividir la fuerza de cada resorte entre el número de aristas del nodo (`4 / max(4, grado)`) y limitar la velocidad a 25 px por cuadro.

Mientras no toques el grafo, se encuadra solo (`fit()`): calcula el rectángulo que ocupan los nodos y ajusta el zoom con suavidad. En cuanto haces zoom o lo mueves, deja de hacerlo.

---

## 6. Formato del CSV

Las dos páginas exportan en UTF-8 con BOM (para que Excel lea bien los acentos), separado por comas y con todos los campos entre comillas.

Si un campo empieza por `=`, `+`, `-` o `@`, se le antepone `'`. Sin eso, una bio como `=HYPERLINK(...)` se ejecutaría como fórmula al abrir el CSV en Excel (*inyección CSV*).

Si en tu Excel salen todas las columnas juntas, ábrelo con **Datos → Desde texto/CSV** y elige *coma* como separador.

| Detector | Simulador |
|---|---|
| login, relacion, riesgo, motivos, aristas_anillo, seguidores, seguidos, repos_publicos, edad_dias, creada, bio, url | login, es_granja, marcada, riesgo, perfil, red, mutuos, agrupamiento, motivos, seguidores, seguidos, repos_publicos, edad_dias, bio |

---

## 7. Límites

- El detector ve una **muestra**. Con 60 peticiones por hora solo puede mirar unas decenas de cuentas; con token, cientos.
- La API devuelve seguidores y seguidos de 100 en 100. Una cuenta con 50.000 seguidores no se puede leer entera de forma razonable.
- Las señales y pesos son una heurística pensada para enseñar, no un sistema de moderación. No acuses a nadie solo con esto.
- El simulador es estático: genera la red de una vez. No modela el tiempo (follow, esperar, unfollow).

## 8. Ideas para seguir

- **Tiempo en el simulador:** días que pasan, ciclos de follow/unfollow y crecimiento de la granja, con una gráfica.
- **Detector de churn:** guardar instantáneas de un usuario y comparar quién entró y quién salió entre visitas.
- **Comparar con la simulación:** cargar en el simulador el CSV de un análisis real y ver a qué estrategia se parece.
- **Ajuste automático:** buscar los pesos de las señales que maximizan aciertos en el simulador.
