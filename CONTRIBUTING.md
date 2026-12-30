# Guía para colaborar

Gracias por echar una mano. La app y la documentación están en español.

## Avisar de un fallo o proponer algo

Abre una incidencia en GitHub y cuenta qué hiciste, qué esperabas, qué pasó, y en qué móvil y navegador.

**No adjuntes planos, fotos, presupuestos ni proyectos exportados de una casa real.** Reproduce el fallo con el piso de ejemplo. Lo que se publica en GitHub lo ve cualquiera y puede quedar copiado aunque se borre.

## Fallos de seguridad

No los publiques en una incidencia. Usa «Report a vulnerability» en la pestaña **Security** del repositorio.

## Cambiar código

```bash
npm install
npm run dev
npm run tipos && npm test
npx playwright install chromium && npm run build && npm run test:e2e
```

1. Un cambio por petición, con su prueba si toca cálculos o datos.
2. Los campos nuevos del proyecto son opcionales, para que los archivos antiguos se sigan abriendo.
3. No subas claves, firmas de Android ni archivos `.env`.

## Lo que no se negocia

- **No inventar.** Normativa, medidas y precios llevan fuente, o la app dice que no lo sabe.
- **Seguridad primero.** En electricidad, gas y estructura se avisa y se recomienda un profesional.
- **Los datos son de quien usa la app.** Sin telemetría y sin enviar nada fuera sin avisar antes.
- **Para cualquiera.** Frases claras, botones grandes, teclado y contraste AA.

Al colaborar aceptas que tu aportación se publique con la [licencia MIT](LICENSE).
