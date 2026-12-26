# La Penúltima

Libreta de barra: una app web instalable, en español y para el móvil, que apunta lo que bebes con un toque. Funciona sin conexión.

**Los registros no están aquí.** Se guardan solo en el móvil (IndexedDB). La app no tiene servidor ni hace conexiones a terceros.

## Cómo está hecha

HTML, CSS y JavaScript sin dependencias ni compilación. GitHub Pages sirve la rama `main` tal cual.

| Archivo | Qué hace |
|---|---|
| `js/fechas.js` | Fechas y corte de las 6:00 |
| `js/calculos.js` | Totales, rankings, rachas y límites |
| `js/logros.js` | Logros. Suman a lo largo del año; ninguno premia beber mucho en una noche |
| `js/datos.js` | Base de datos y copias de seguridad |
| `js/app.js` | Pantallas |
| `sw.js` | Funcionamiento sin conexión y actualizaciones |

## Al cambiar algo

1. `node herramientas/version.mjs`: actualiza la versión de `sw.js`. Sin este paso, los móviles no reciben el cambio.
2. `node --test pruebas/*.test.mjs` y `node pruebas/movil.cjs [carpeta-de-capturas]` (necesita Playwright).

Para no perder registros, las migraciones de `js/datos.js` solo añaden: nunca borran almacenes ni la base de datos. Tampoco hay que cambiar el nombre del repositorio: la dirección sería otra y habría que reinstalar.

Tipografías Tilt Neon y Barlow, con licencia SIL OFL (en `fonts/`).
