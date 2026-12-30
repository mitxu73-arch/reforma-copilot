# Android

## Requisitos

Node 24 o posterior, JDK 21 y el SDK de Android con la plataforma 37 (Android Studio lo instala). Funciona desde Android 8.

## APK de prueba

```bash
npm install
npm run android:apk
```

Queda en `android/app/build/outputs/apk/debug/app-debug.apk`. Pásalo al móvil, ábrelo y permite instalar aplicaciones de ese origen. También puedes abrir la carpeta `android/` en Android Studio.

El APK de prueba va firmado con una clave de desarrollo **de tu ordenador**. Una versión compilada en otro equipo no puede actualizarla: hay que desinstalar antes, y eso borra los datos. Exporta primero.

## APK definitivo

1. Crea tu clave y guárdala fuera del repositorio:

```bash
keytool -genkey -v -keystore reforma.jks -keyalg RSA -keysize 4096 -validity 10000 -alias reforma
```

2. En Android Studio: Build, Generate Signed App Bundle or APK.
3. Sube `versionCode` en `android/app/build.gradle` en cada versión.

Cambia `appId` en `capacitor.config.ts` por uno tuyo antes de publicar en una tienda.

## Ajustes propios

- Sin copia automática en la nube, por privacidad.
- `http` permitido solo para hablar con Ollama en la red local; el código rechaza cualquier otra dirección sin cifrar.
- El APK se compila sin service worker: los archivos ya van dentro.
