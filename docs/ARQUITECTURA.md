# Arquitectura

Aplicación web sin servidor. La lógica de dominio son funciones puras; la interfaz solo las llama.

```
            ┌────────────── interfaz (React) ──────────────┐
            │ plano 2D (Konva) · 3D (three.js) · vistas · IA│
            └──────┬───────────────────────────────┬───────┘
                   │ lee y edita                   │ pregunta
          ┌────────▼────────┐             ┌────────▼────────┐
          │ almacén Zustand │             │ ia/ búsqueda,   │
          │ deshacer, guarda│             │ citas, riesgos  │
          └──┬───────────┬──┘             └──┬───────────┬──┘
   ┌─────────▼───┐  ┌────▼─────┐      ┌──────▼─────┐ ┌───▼───────────────┐
   │ dominio/    │  │ IndexedDB│      │ documentos │ │ Ollama o API      │
   │ cálculos    │  │ (idb)    │      │ y guía     │ │ (opcional)        │
   └─────────────┘  └──────────┘      └────────────┘ └───────────────────┘
```

## Carpetas

```
src/
  dominio/    Tipos (Zod), geometría, normativa, electricidad, fontanería,
              materiales, presupuesto, plan de obra, simulación, riesgos y plantillas.
              Diseño: `estilos`, `diseno` (amueblar y buscar sitio), `instalaciones` (propuestas) y `ordenes` (cambios pedidos con palabras). Sin React ni navegador.
  datos/      IndexedDB, almacén, exportar e importar, archivos, tarifas, PDF, guardado en Android.
  ia/         Troceado, búsqueda, guía incluida, cliente del modelo y verificación de respuestas.
  plugins/    Registro de extensiones y una de ejemplo.
  ui/         Componentes, panel del copiloto, plano/ (2D y 3D) y vistas/.
e2e/          Recorridos de aceptación con Playwright y axe.
ejemplos/     Proyecto y documento de muestra, inventados.
android/      Proyecto nativo de Capacitor.
docs/         Esta documentación.
```

## Cómo circulan los datos

1. Cada edición pasa por `almacen.ts`, que guarda una instantánea inmutable. Deshacer es volver a la anterior.
2. El autoguardado escribe en IndexedDB con un **número de revisión**. Si otra pestaña guardó antes, avisa en vez de pisar cambios.
3. Avisos, mediciones, presupuesto y calendario se **calculan** a partir del proyecto. Los precios y cantidades que cambias a mano se respetan al recalcular.

## Versión para Claude

`src/claude/` solo actúa con `--mode claude`. `plataforma.ts` pide las capacidades, `nube.ts` copia IndexedDB a la cuenta (comprimido y en partes de menos de 256 KiB) y `tope.ts` cuenta las preguntas del día. El resto del código es el mismo que en la web.

## Cómo responde el copiloto

1. `riesgos.ts` detecta electricidad, gas, estructura, amianto y otros con reglas fijas. No depende del modelo.
2. `indice.ts` busca con BM25 en español (raíces y sinónimos) y mide qué parte de la pregunta cubre cada fragmento.
3. Si nada la cubre lo suficiente, responde «No lo sé» y **no llama al modelo**.
4. Sin modelo, devuelve frases literales. Con modelo, comprueba citas y cifras: una respuesta sin citas se descarta y una cifra que no está en las fuentes se señala y baja la confianza.

La confianza mide cuánto respaldan las fuentes la respuesta. No es una probabilidad de acierto.

## Seguridad

- Política de seguridad de contenido inyectada al compilar: solo se ejecuta código propio.
- El texto de documentos y modelos se muestra como texto, nunca como HTML.
- Los JSON importados se validan enteros antes de escribir nada, y siempre crean un proyecto nuevo.
- `http://` solo se admite hacia la red local.
