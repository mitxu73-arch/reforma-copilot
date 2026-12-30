# Plugins

Un plugin añade comprobaciones o conocimiento. Se registra al compilar: la app nunca descarga ni ejecuta código ajeno.

1. Crea `src/plugins/mi-plugin.ts`:

```ts
import type { Plugin } from './registro';

export const miPlugin: Plugin = {
  id: 'ventilacion',
  nombre: 'Ventilación',
  revisar: (p) => p.estancias.some((e) => e.tipo === 'bano') && !p.huecos.some((h) => h.tipo === 'ventana')
    ? [{ id: 'vent-1', nivel: 'info', texto: 'No hay ninguna ventana dibujada.', consejo: 'Comprueba cómo se ventila el baño.' }]
    : [],
  conocimiento: [{
    origen: 'guia', documento: 'Notas de ventilación', url: 'https://…',
    fragmento: { id: 'vent-doc-1', texto: 'Texto que podrá citar el copiloto.', seccion: 'Baño', pagina: null },
  }],
};
```

2. Añádelo a `PLUGINS` en `src/plugins/registro.ts`.
3. Escribe una prueba.

Reglas: `revisar` se ejecuta a menudo, así que debe ser rápida y sin efectos. Todo conocimiento indica su procedencia; si es un consejo y no una norma, dilo. Ejemplo real: `src/plugins/accesibilidad.ts`.
