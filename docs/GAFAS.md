# Pasear con gafas 3D

![Lo que ve cada ojo](img/gafas.jpg)

## Con el móvil dentro de un visor

Sirven las de cartón o plástico en las que se mete el teléfono. El móvil necesita giroscopio.

1. Abre la app en el navegador del móvil (Chrome en Android, Safari en iPhone).
2. Entra en **Diseño** y toca **Gafas**.
3. Elige **Con el móvil dentro de unas gafas** y mete el teléfono, tumbado, antes de que acabe la cuenta atrás.
4. Gira la cabeza para mirar. Para moverte, mira un círculo del suelo hasta que se llene. Si el visor tiene botón, también vale.

Si ves doble, ajusta en esa misma ventana la separación de las lentes.

## Sin gafas

Elige **Pasear sin gafas**: una sola imagen a pantalla completa. Arrastra con el dedo o mueve el móvil para mirar, y toca un círculo del suelo para ir hasta él.

## Con gafas independientes

En Meta Quest y otras con navegador compatible con WebXR, abre la app en el navegador de las gafas y elige **Con las gafas que llevo puestas**. Señala un círculo con el mando y aprieta el gatillo. La palanca gira a saltos.

El proyecto se guarda en cada dispositivo: para verlo en las gafas, expórtalo en Ajustes e impórtalo allí.

## Antes de ponértelas

Hazlo sentado o en un sitio despejado. Quítatelas si te mareas. Respeta la edad que indique el fabricante. Los tamaños salen de tu plano: si el plano está mal medido, el paseo también.

## Para desarrollar

| Archivo | Qué hace |
|---|---|
| `src/dominio/paseo.ts` | Reparte los círculos por el suelo libre y comprueba que no se atraviesan paredes |
| `src/ui/plano/movimiento.ts` | Permiso y lectura del sensor |
| `src/ui/plano/Gafas.tsx` | Dibujo para cada ojo, fundidos, mirada y mandos |
| `src/ui/plano/EntrarGafas.tsx` | Ventana previa |

WebXR y los sensores exigen `https` (o `localhost`). `VITE_ENLACE` añade, si no hay sensor, una dirección para abrir la app en el navegador.
