# La Penúltima

Libreta de barra: una app web instalable, en español y para el móvil, que apunta lo que bebes con un toque. Funciona sin conexión.

**Los registros no están aquí.** Se guardan solo en el móvil (IndexedDB). La app no se conecta a ningún sitio salvo que entres en un grupo; entonces se envían tu apodo, tus totales y, si lo activas, qué bebes, cuánto gastas y lo que acabas de apuntar.

## Cómo está hecha

HTML, CSS y JavaScript sin dependencias ni compilación. GitHub Pages sirve la rama `main` tal cual.

| Archivo | Qué hace |
|---|---|
| `js/fechas.js` | Fechas y corte de las 6:00 |
| `js/calculos.js` | Totales, rankings, rachas y límites |
| `js/logros.js` | Logros. Suman a lo largo del año; ninguno premia beber mucho en una noche |
| `js/datos.js` | Base de datos y copias de seguridad |
| `js/grupo.js`, `js/config.js` | Conexión con el grupo y dirección del servidor |
| `js/app.js` | Pantallas |
| `sw.js` | Funcionamiento sin conexión y actualizaciones |

## Grupos (opcional)

`servidor/` es un Worker de Cloudflare: guarda apodos y totales, y envía las notificaciones. No necesita claves ni configuración; cada grupo crea las suyas. Los registros nunca pasan por él. El total con la noche en curso se guarda aparte y no se enseña hasta las 6:00.

- Se despliega importando este repositorio en Cloudflare con `servidor` como directorio raíz.
- Después: `node herramientas/servidor.mjs https://la-penultima.CUENTA.workers.dev`. Con la dirección vacía, la app oculta los grupos.

## Al cambiar algo

1. `node herramientas/version.mjs`: actualiza la versión de `sw.js`. Sin este paso, los móviles no reciben el cambio.
2. `node --test pruebas/*.test.mjs` y `node pruebas/movil.cjs [carpeta-de-capturas]` (necesita Playwright). Para los grupos, `pruebas/grupo.cjs` (instrucciones dentro).

Para no perder registros, las migraciones de `js/datos.js` solo añaden: nunca borran almacenes ni la base de datos. Tampoco hay que cambiar el nombre del repositorio: la dirección sería otra y habría que reinstalar.

Tipografías Tilt Neon y Barlow, con licencia SIL OFL (en `fonts/`).
