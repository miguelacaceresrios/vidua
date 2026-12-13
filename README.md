<p align="center">
  <img src="docs/banner.png" alt="Vidua">
</p>

<p align="center">
  Entiende cómo funcionan las granjas de seguidores de GitHub y cómo atraparlas.<br>
  Un detector para cuentas reales y un simulador para ver las dos caras de la moneda.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/dependencias-ninguna-34D399?style=flat-square" alt="Sin dependencias">
  <img src="https://img.shields.io/badge/API_de_GitHub-solo_lectura-8B949E?style=flat-square" alt="Solo lectura">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-F9A8D4?style=flat-square" alt="Licencia MIT"></a>
</p>

![Detector](docs/detector.png)

![Simulador con una granja camuflada](docs/camuflada.png)

## Qué hace

- **Detector.** Escribes un usuario de GitHub y Vidua puntúa a sus seguidores y seguidos con señales típicas de granja: sigue a miles, seguidores ≈ seguidos, cuenta nueva, sin repos, bio "F4F". Luego comprueba par a par si las cuentas sospechosas se siguen entre sí. Una granja se delata porque forma un **anillo**: un grupo donde casi todos se siguen con todos.
- **Simulador.** Una red social inventada con una granja dentro. Le cambias la estrategia (cuántas cuentas, qué tan densa, qué tan camuflada, cuánto se mezcla con gente real) y ves en vivo si el detector la atrapa, cuántas falsas alarmas da y cuánto "gana" la granja.
- **Grafo interactivo.** Rueda para hacer zoom, arrastrar para moverte, clic para ver el detalle y doble clic para abrir el perfil.
- **Exportar CSV** en las dos páginas, listo para Excel.

Vidua **nunca sigue ni deja de seguir a nadie**. El detector solo hace peticiones de lectura a la API pública, y el simulador no se conecta a internet.

## Requisitos

- Un navegador moderno (Edge, Chrome, Firefox).
- Para los tests: [Node.js](https://nodejs.org/) 18 o superior.

No hay nada que instalar ni compilar.

## Uso

1. Descarga o clona el repositorio.
2. Abre `index.html` (Detector) o `simulador.html` (Simulador) con doble clic.

En el **Detector**, pulsa **Demo** para ver un anillo de ejemplo sin gastar peticiones. Sin token, GitHub permite 60 peticiones por hora y los valores por defecto gastan unas 48. Con un token **sin ningún permiso** el límite sube a 5000 y puedes cruzar anillos más grandes. El token se queda en memoria y no se guarda.

En el **Simulador**, prueba los cuatro botones de *Estrategias típicas*:

| Estrategia | Qué pasa |
|---|---|
| Descarada | El perfil la delata: el detector atrapa el 100 %. |
| Camuflada | El perfil ya no dice nada, pero la red sí: se siguen todos entre sí. |
| Mezclada | Además sigue a mucha gente real y su círculo se diluye. Se escapa buena parte. |
| Escondida | Anillo disperso: casi no la ve nadie… y casi no da seguidores. |

También se pueden abrir directamente: `index.html#demo`, `simulador.html#camuflada`.

## Cómo funciona

Todo está explicado en [docs/como-funciona.md](docs/como-funciona.md): cómo operan las granjas, el stack, cada señal con su peso, la densidad del anillo, el modelo del simulador y la física del grafo.

## Mejoras

Las mejoras pendientes y las ya hechas, ordenadas por prioridad, están en [TIERLIST.md](TIERLIST.md).

## Desarrollo

```powershell
node tools/vivo.js
```

Abre `http://127.0.0.1:4321/`. Cada vez que guardas un archivo, la página se actualiza sola: los cambios de CSS se aplican sin recargar y los de HTML o JS recargan la página.

## Tests

```powershell
node --test
```

Comprueban las señales de puntuación, que la misma semilla genere la misma red y que el detector se comporte como se espera ante cada estrategia, además del formato CSV.

## Licencia

[MIT](LICENSE)
