/** Plugin de ejemplo: avisa de puertas estrechas. El umbral es un consejo de uso, no una norma. */
import type { Plugin } from './registro';

const PASO_COMODO_M = 0.7;
export const accesibilidad: Plugin = {
  id: 'accesibilidad', nombre: 'Paso cómodo',
  revisar: (p) => p.huecos.filter((h) => h.tipo === 'puerta' && h.ancho < PASO_COMODO_M).map((h) => ({
    id: `paso-${h.id}`, nivel: 'info', texto: `Hay una puerta de ${Math.round(h.ancho * 100)} cm.`,
    consejo: 'Por debajo de 70 cm cuesta pasar muebles o una silla de ruedas. Es una recomendación, no una exigencia normativa comprobada.',
    elemento: { col: 'paredes', id: h.paredId },
  })),
};
