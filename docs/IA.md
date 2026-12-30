# Conectar un modelo de IA

Es opcional. Sin modelo, el copiloto ya busca y cita.

## Ollama en el mismo ordenador

1. Instala [Ollama](https://ollama.com) y descarga un modelo que admita español, por ejemplo `ollama pull <modelo>`.
2. Permite que la web lo use. Cambia la dirección por la que ves en el navegador:

```bash
OLLAMA_ORIGINS="http://localhost:5173" ollama serve
```

3. En Ajustes, escribe `http://localhost:11434/v1`, pulsa «Probar conexión» y elige el modelo.

Para buscar por significado, además de por palabras, descarga un modelo de vectores e indícalo en Ajustes.

## Ollama desde el móvil

- **APK:** arranca Ollama con `OLLAMA_HOST=0.0.0.0` y usa la IP del ordenador, por ejemplo `http://192.168.1.20:11434/v1`. Hazlo solo en tu red de confianza: Ollama no pide contraseña.
- **PWA con https:** el navegador bloquea las direcciones `http://` de la red local. Usa el APK o pon Ollama detrás de https.

## Servicio compatible con OpenAI

Escribe la dirección terminada en `/v1`, la clave y el modelo. La clave se guarda solo si lo pides. En un ordenador compartido no la recuerdes: el navegador no la cifra.

Las preguntas y los fragmentos relevantes salen hacia ese servicio. No subas documentos con datos personales si no confías en él.

Referencia: [compatibilidad de Ollama](https://docs.ollama.com/api/openai-compatibility).

## Dentro de Claude, con tu plan

`npm run build:claude` genera `dist-claude/`, pensada para crear un artifact de Claude con las capacidades `sample` (con imágenes), `db`, `user`, `assets` y `downloads`. No lleva clave: cada pregunta gasta del plan de quien la abre, y Claude pide permiso la primera vez.

- **Fuentes:** con cada pregunta se envían el resumen del proyecto, los fragmentos relevantes de los documentos y la foto que adjuntes. Las afirmaciones sin fuente se señalan.
- **Tope diario:** 15 preguntas por defecto, contadas en cada navegador. La app avisa cuando quedan pocas y, al llegar, deja de consultar a Claude y responde con frases literales de las fuentes.
- **Límite del plan:** la página no puede leer cuánto queda. Se mira en Claude, Ajustes, Uso. Si el plan se agota, la app lo dice y no reintenta.
- **Datos:** se guardan en la cuenta de Claude de cada persona, en una zona privada. Si dos dispositivos cambian lo mismo a la vez, se conserva la otra versión como «(copia)».
- **Traer un proyecto:** exporta el JSON en la web o el APK e impórtalo en la portada.

## Cambios pedidos con palabras

«Pon un sofá en el salón», «amuebla la casa en estilo nórdico» o «coloca la electricidad» se aplican sobre el plano y se pueden deshacer.

- Las frases sencillas se entienden en el propio dispositivo, sin modelo y sin gastar del plan.
- Para el resto, Claude devuelve una lista de acciones. La app solo acepta las que conoce (`src/dominio/ordenes.ts`) y comprueba cada una.
- El copiloto no puede tirar paredes ni borrar habitaciones.
- La electricidad y el agua son una propuesta con reglas de comodidad y distancias de la guía. No es un proyecto: lo calcula, monta y certifica un profesional.
