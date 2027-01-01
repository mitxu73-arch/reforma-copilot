# Esquema de datos

**No hay servidor ni endpoints propios.** La búsqueda y los cálculos caben en el dispositivo. La fuente de verdad es [`src/dominio/tipos.ts`](../src/dominio/tipos.ts): de esos esquemas de Zod salen los tipos y la validación.

Unidades: metros en el plano, milímetros en tubos, mm² en cables, euros **sin IVA**, días naturales y fechas `AAAA-MM-DD`.

## IndexedDB `reforma-copilot`, versión 1

| Almacén | Contenido | Índice |
|---|---|---|
| `proyectos` | Un `Proyecto` completo por registro | |
| `blobs` | Imágenes y PDF originales | `proyecto` |
| `documentos` | Documento y sus fragmentos, con vectores opcionales | `proyecto` |
| `mensajes` | Conversación con citas, riesgos y confianza | `proyecto` |
| `ajustes` | Tema, proyecto activo y conexión de IA | |

## `Proyecto`

| Campo | Contenido |
|---|---|
| `version`, `id`, `nombre`, `creado`, `revision`, `ejemplo` | Identidad y control de cambios |
| `vivienda`, `alcance` | Año, altura de techo, notas y qué se reforma |
| `fondo` | Plano subido: imagen, posición, `metrosPorPx`, si está calibrado |
| `paredes` | Extremos, grosor, altura, `tipo` (desconocida, tabique, carga), `estado` (existente, nuevo, demoler) |
| `huecos` | Puerta o ventana, pared, posición de 0 a 1, medidas |
| `estancias` | Polígono, tipo, suelo y color de antes y después |
| `electricos`, `circuitos` | Puntos con altura, circuito y modelo elegido (`equipo`); sección, automático y longitud |
| `tuberias` | Red, recorrido, material, diámetro, pendiente, altura |
| `muebles` | Muebles, aparatos, bajante y llave de paso. `color` es opcional: sin él manda el estilo. `precio` y `tengo` son opcionales y los pone el usuario. También opcionales: `modelo` (ver `src/dominio/modelos.ts`), `partes` (color por parte), `acabados` (material por parte) y `z` (altura desde el suelo). Una versión anterior los ignora y dibuja el modelo de siempre |
| `disenos` | Hasta 6 diseños guardados: muebles, suelos, colores y una miniatura. Opcional; versiones anteriores lo ignoran |
| `estilo` | Estilo de decoración, opcional. Versiones anteriores lo ignoran |
| `ofertas` | Precios que han dado las empresas: `gremio`, `empresa`, `importe`, `conIva`, `fecha`, `notas`, `elegida` (una por gremio, sustituye a la estimación en el total). Opcional; versiones anteriores lo ignoran |
| `partidas`, `compras`, `gastos`, `imprevistosPct`, `ivaPct` | Presupuesto |
| `compras` (detalle) | `neto` es lo que pide la obra; `cantidad`, los envases enteros. `precio` es por envase y con IVA, o `null`. `precioPropio` protege tus cambios al recalcular |
| `inicioObra`, `fases`, `tareas`, `fotos` | Plan de obra |
| `comprobaciones` | Comprobaciones de seguridad marcadas |

## Archivo de exportación

```json
{
  "formato": "reforma-copilot",
  "version": 1,
  "exportado": "2026-12-22T10:00:00.000Z",
  "proyecto": {},
  "documentos": [],
  "mensajes": [],
  "archivos": [{ "id": "…", "tipo": "image/jpeg", "base64": "…" }]
}
```

No incluye la configuración ni la clave de IA. **Sí incluye tus documentos y fotos**: trátalo como un archivo privado.

Al cambiar el esquema: sube `VERSION_ESQUEMA`, añade la migración en `intercambio.ts` y en `bd.ts`, y conserva el ejemplo anterior como prueba.

## Servicios externos opcionales

Solo si activas un modelo. Se usan tres rutas de la API de OpenAI: `GET /models`, `POST /chat/completions` y `POST /embeddings`.
