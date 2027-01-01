# Decisiones técnicas y riesgos

## Decisiones

| Decisión | Motivo | Coste asumido |
|---|---|---|
| Sin servidor | Privacidad, coste cero y uso sin conexión | No hay sincronización ni colaboración |
| Zod como único esquema | Tipos y validación no se desincronizan | Algo más de peso |
| Búsqueda por palabras con vectores opcionales | Funciona sin descargar modelos y se puede explicar | Falla con sinónimos que no conoce |
| Respuestas literales si no hay modelo | Es imposible inventar | Se leen peor que un texto redactado |
| Reglas fijas para los riesgos | Un aviso de seguridad no puede depender de un modelo | Puede avisar de más |
| Presupuesto y avisos calculados | Siempre coinciden con el plano | Hay que recalcular partidas a petición |
| Konva para 2D y three.js para 3D | Maduros, táctiles y con licencia MIT | Dos motores que pesan; el 3D se carga aparte |
| Plugins al compilar | Sin código remoto | Añadir uno exige compilar |
| Capacitor para Android | Mismo código para web y APK | Requiere Node 24 y el SDK de Android |
| Peticiones a Ollama por la capa nativa en el APK | La vista web bloquea `http://` | Android obliga a permitir `http` en general; el código lo limita a la red local |
| Sin copia en la nube de Android | Privacidad | Al cambiar de móvil hay que exportar |

Valores asumidos: IVA del 21 %, imprevistos del 15 %, techo de 2,5 m, tabiques de 10 cm y obra en días naturales. Todos se pueden cambiar.

## Riesgos

| Riesgo | Gravedad | Qué se hace | Qué queda |
|---|---|---|---|
| Alguien toma la app por un proyecto técnico | Alta | Avisos fijos, comprobaciones previas y profesional indicado en cada tarea | Depende de quien la use |
| Cambio del REBT | Alta | Valores en un solo archivo, con fuente y fecha | Actualizarlo al publicarse |
| Plano mal calibrado | Alta | Avisa si falta calibrar | Mide también una segunda distancia |
| Derribar un muro de carga | Alta | Las paredes nacen como «desconocida» y demoler genera aviso y tarea | La app no puede saber qué es de carga |
| El modelo se equivoca con soltura | Alta | Citas obligatorias, control de cifras y descarte | Puede interpretar mal una cita correcta |
| Instrucciones ocultas en un documento | Media | El modelo no puede ejecutar acciones; las fuentes se tratan como datos | Puede sesgar una respuesta |
| Pérdida de datos del navegador | Alta | Pide almacenamiento persistente y ofrece exportar | iOS puede borrar datos de webs no instaladas |
| Precios desfasados | Media | Origen visible en cada partida | Pide tres presupuestos |
| Móviles modestos con 3D | Media | Carga aparte y mensaje si falla | No probado en dispositivos reales |
| Vulnerabilidades en dependencias | Baja | `npm audit` da avisos solo en herramientas de compilación (Capacitor CLI y Workbox) | Revisar al actualizar |

## Qué se ha probado y qué no

Probado: cálculos, importación, búsqueda y recorridos completos en Chromium de escritorio y móvil emulado; accesibilidad automática WCAG 2 A y AA en claro y oscuro.

Sin probar: Safari, Firefox, móviles físicos, lector de pantalla con personas y un servidor Ollama real (se usó uno simulado). Las reglas automáticas de accesibilidad no garantizan por sí solas el nivel AA.

## Precios de los muebles

La lista de muebles usa la horquilla que publica [RealAdvisor](https://realadvisor.es/es/blog/cuanto-cuesta-amueblar-un-piso) (agosto de 2026) y suma siempre el precio más bajo, con la palabra «desde». Los muebles que esa guía no recoge quedan sin precio, en vez de inventarlo. No se suman al presupuesto de la obra.

## Mueble sobre una foto en vez de realidad aumentada

La realidad aumentada en directo (WebXR) necesita acceso a la cámara y al seguimiento del móvil, y no se puede contar con ello dentro de Claude ni en el navegador interno de Android. En su lugar se coloca el mueble sobre una foto: se supone un objetivo de 26 mm, y el usuario ajusta la inclinación y la altura con una cuadrícula de 1 m. El tamaño es aproximado y la app lo dice. La foto no sale del dispositivo ni se guarda en el proyecto.

## Esquema de instalaciones

`src/dominio/esquema.ts` convierte el plano en una red de piezas (E1, E2… y F1, F2…) unidas por tramos. De ahí salen la pantalla «Instalaciones», los metros de la lista de materiales, el cable de la vista 3D, las bajadas de Rayos X y la caída de tensión: así todas cuentan lo mismo.

- **Cajas:** si no están en el plano se suponen, sobre un interruptor y a 30 cm del techo, y se marcan como supuestas. Con más de nueve puntos la habitación lleva varias. Es un criterio propio, no una norma.
- **Cables:** tres por circuito y por punto; dos a un interruptor y tres a un conmutador. Cada circuito va en su tubo. La cocina va directa desde el cuadro.
- **Agua:** los tubos que comparten camino se unen hasta que se separan en una te. El tramo común se calcula con los caudales de los aparatos a los que sirve.
- **Modelos:** la app no sabe qué enchufe o grifo tienes. Los escribe el usuario (`equipo`); mientras tanto dice «sin elegir».
- Los números se recalculan al añadir o quitar piezas.

## Rayos X

Dibuja lo que hay en el plano, no lo que hay dentro de la pared, y la pantalla lo dice siempre. Los cables suben en vertical hasta el techo y rodean puertas y ventanas: es un recorrido propuesto. Al tocar un punto se avisa si hay algo a menos de 15 cm, pero nunca se dice que se pueda taladrar: siempre se pide un detector y cortar la luz. Los desagües no aparecen porque el plano los lleva por el suelo. La foto de la pared no sale del dispositivo ni se guarda en el proyecto.

## Imágenes realistas

Todo se calcula en el dispositivo, sin servicios externos. La imagen se «revela» sumando muchas pasadas, cada una con una sola luz: el sol, un punto de una ventana o de una lámpara, o la luz que rebota en paredes, suelo y muebles. Esta última sale de una captura de la propia habitación, que también da los reflejos. Al final se ajustan la exposición y el tono como en una cámara. La vista 3D usa la misma luz: mientras se mueve es más sencilla, y al parar se va afinando.

Es un cálculo aproximado, no un trazado de rayos completo, y sigue siendo una imagen por ordenador: los colores, brillos y texturas son orientativos y no sirven para elegir un material sin ver una muestra. En un móvil lento la foto se corta a los 35 segundos con las pasadas que haya dado tiempo a hacer.

## Película

Se hace cuadro a cuadro con `VideoEncoder` y la biblioteca [Mediabunny](https://mediabunny.dev) (licencia MPL-2.0, compatible con distribuir la app bajo MIT; se carga aparte y no se ha modificado), con música generada en el momento, sin servicios externos ni canciones de terceros. Tarda varios minutos, pero cada cuadro lleva la misma luz que la foto y no hay tirones. Si el navegador no tiene `VideoEncoder`, se graba en directo con `MediaRecorder`, con menos calidad; si tampoco existe, se avisa y queda la foto.

## Precios de las empresas

La comparación se hace con IVA y contra una estimación que la app llama siempre orientativa. Señala un precio por debajo del 70 % o por encima del 140 % del de en medio para que se pregunte, pero no recomienda ninguna empresa. El mensaje no lleva nombre, dirección ni otros datos personales y no se envía solo.

## Gafas 3D

Hay dos caminos. Para el móvil dentro de un visor se dibujan dos imágenes deformadas al revés que la lente, con los valores habituales de los visores de cartón, y se gira con `deviceorientation`; no se usa WebXR porque en el móvil depende de componentes que no siempre están. Para gafas independientes se usa WebXR. Moverse es saltar de un punto a otro con un fundido: andar de forma continua marea más.

Un navegador no sabe el tamaño real de la pantalla ni qué visor se usa, así que la escala es aproximada y la separación de las lentes se puede ajustar. La posición de la cabeza solo se sigue en gafas independientes. Se ha probado con sensores y gafas simulados, no con aparatos reales. Dentro de las aplicaciones de Claude no llega el movimiento del móvil: allí hay que abrirlo en el navegador.
