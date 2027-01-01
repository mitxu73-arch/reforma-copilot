# ReformaCopilot

Copiloto para planificar y seguir la reforma de tu casa: plano 2D y 3D, electricidad, fontanería, presupuesto, plan de obra y un asistente que cita sus fuentes. Funciona sin conexión y guarda todo en tu dispositivo.

**[Abrir la aplicación en el navegador](https://mitxu73-arch.github.io/reforma-copilot/)**, sin instalar nada ni crear una cuenta. Tus datos se quedan en tu dispositivo.

> **Información orientativa, no sustituye a un profesional.** En España, la instalación eléctrica y la de gas deben ejecutarlas y certificarlas empresas habilitadas. No toques un muro sin que un técnico confirme que no es de carga.

![Salón del piso de ejemplo, amueblado con un toque y dibujado en el propio dispositivo](docs/img/salon.jpg)

> **In English:** open-source, local-first renovation planner in Spanish: 2D/3D floor plan, wiring and plumbing, budget, work plan, photo-like renders and a VR walkthrough for phone viewers and WebXR headsets. MIT licensed.

## Qué hace

| Módulo | Incluye |
|---|---|
| **Plano** | Subir foto o PDF, calibrar con una medida real, paredes, habitaciones, puertas, ventanas, muebles, capas, deshacer y rehacer |
| **Diseño** | Amueblar la casa o una habitación con un toque, varios estilos (nórdico, japandi, mediterráneo…), catálogo de muebles que se mueven con el dedo, colores y suelos, foto realista (vertical o apaisada) con luz de ventanas, lámparas y rebotes calculada en el propio dispositivo, propuesta de electricidad y agua, fases de obra, varios diseños guardados, minimapa y lista de muebles con precios, más de 100 muebles y modelos, color y material por partes, arrastrar desde el catálogo, terraza y jardín, un mueble sobre una foto de tu casa y una película de la reforma hecha cuadro a cuadro en el dispositivo |
| **Gafas 3D** | Pasear por la reforma a tamaño real con el móvil dentro de un visor barato o con gafas compatibles con WebXR (Meta Quest y otras). [Cómo se usa](docs/GAFAS.md) |
| **Electricidad** | Circuitos C1 a C5, puntos mínimos, sección, caída de tensión, automáticos, volúmenes del baño, materiales |
| **Fontanería** | Agua fría, caliente y desagües, diámetros, pendientes, distancias a la bajante, materiales |
| **Presupuesto** | Partidas desde el plano, «lo hago yo», mensaje para pedir precio a cada gremio y comparación de lo que contestan, gastos reales, CSV y PDF |
| **Materiales** | Todo lo necesario para terminar la obra, en rollos, sacos y cajas enteros: cable por color, tubo, cajas, enchufes, protecciones, fontanería, azulejo, adhesivo, pintura, suelo y rodapié. Importa tarifas y presupuestos. [Cómo se calcula](docs/MATERIALES.md) |
| **Instalaciones** | La casa sin muebles, con los cables y tubos a la vista, cada pieza numerada (E1, F1…), las distancias entre codos, tes, cajas y enchufes, y una ficha al tocar cada cosa: cables que pasan, sección, material, diámetro y espesor |
| **Rayos X** | Cada pared de frente con sus cables y tubos según el plano, medidas para marcar, comprobación de un punto antes de taladrar y la misma vista sobre una foto de la pared |
| **Obra** | Pantalla «Hoy» con una tarea cada vez (pasos, herramientas, material y foto), fases, tareas con dependencias, listas de pasos, calendario, fotos y comparador |
| **Copiloto** | Preguntas sobre tus documentos, tu proyecto y la guía incluida, con citas, nivel de confianza y avisos de riesgo. Si no hay fuentes, dice «No lo sé» |

Fuera del alcance de esta versión: cálculo de estructuras, memoria técnica oficial, reconocimiento de texto en PDF escaneados y sincronización entre dispositivos. Ver [hoja de ruta](docs/ROADMAP.md).

## Ponerlo en marcha

Necesitas [Node.js](https://nodejs.org) 22 o posterior (24 o posterior para el APK).

```bash
npm install
npm run dev        # http://localhost:5173
```

Para probarlo ya, elige «Un piso de ejemplo» en el asistente inicial, o importa [`ejemplos/piso-ejemplo.json`](ejemplos/piso-ejemplo.json). Después sube [`ejemplos/manual-termo-ficticio.txt`](ejemplos/manual-termo-ficticio.txt) en Documentos y pregunta «¿cuántos años dura la garantía del calderín?».

| Orden | Para qué |
|---|---|
| `npm run build` | Comprueba tipos y genera la web en `dist/` |
| `npm run build:claude` | Genera en `dist-claude/` la versión que se abre dentro de Claude. Ver [guía de IA](docs/IA.md) |
| `npm run preview` | Sirve `dist/` para probar la instalación y el modo sin conexión |
| `npm test` | Pruebas de cálculos, datos e IA |
| `npm run test:e2e` | Recorridos en navegador, escritorio y móvil (antes: `npx playwright install chromium`) |
| `npm run android:apk` | Compila el APK de prueba. Ver [Android](docs/ANDROID.md) |

### Instalarlo como aplicación

`dist/` es una web estática: súbela a cualquier alojamiento con **https** (GitHub Pages, Netlify, tu propio servidor). Ábrela en el móvil y elige «Instalar» en Ajustes o en el menú del navegador. En iPhone: Compartir, «Añadir a pantalla de inicio». Abrir `index.html` con doble clic no funciona: hace falta un servidor.

## El copiloto

Sin configurar nada, busca en tus documentos y muestra **frases literales** con su fuente. No usa internet.

Para respuestas redactadas, conecta en Ajustes un modelo local con [Ollama](https://ollama.com) o cualquier servidor compatible con la API de OpenAI. Ver [guía de IA](docs/IA.md).

También hay una versión que se abre dentro de Claude y usa el plan de quien la abre, sin clave.

## Privacidad

Esto vale para la web y el APK. La versión para Claude guarda los datos en la cuenta de Claude de cada persona.

- Sin cuentas, sin telemetría y sin servidor propio.
- Los datos viven en el almacenamiento del navegador. **Si borras los datos del sitio, los pierdes**: exporta el JSON de vez en cuando.
- Con un modelo externo activado, cada pregunta envía a ese servidor los fragmentos relevantes de tus documentos. La app lo avisa antes.
- La clave de la API dura lo que la sesión, salvo que pidas recordarla. Nunca se exporta.

## Documentación

- [Arquitectura y carpetas](docs/ARQUITECTURA.md)
- [Esquema de datos](docs/ESQUEMA_DATOS.md)
- [Cálculo de materiales y precios](docs/MATERIALES.md)
- [Normativa y fuentes](docs/NORMATIVA.md)
- [Decisiones y riesgos](docs/DECISIONES_Y_RIESGOS.md)
- [Gafas 3D](docs/GAFAS.md)
- [Hoja de ruta](docs/ROADMAP.md)
- [Plugins](docs/PLUGINS.md), [IA](docs/IA.md) y [Android](docs/ANDROID.md)

## Colaborar

Se agradecen avisos de fallos, ideas y código. Empieza por la [guía para colaborar](CONTRIBUTING.md). No subas planos, fotos ni proyectos de casas reales: usa el piso de ejemplo.

## Licencia

[MIT](LICENSE). Las dependencias conservan sus propias licencias.
