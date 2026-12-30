/** Solo para las pruebas. */
import { DATOS_NUEVO, proyectoVacio } from './plantillas';
import { nuevoId, type Proyecto } from './tipos';

/** Vivienda inventada: alargada, con una pared inclinada, cocina abierta y armario empotrado. */
export function piso(): Proyecto {
  const p = proyectoVacio({ ...DATOS_NUEVO, alturaTecho: 2.7 }), P = ([x, y]: number[]) => ({ x, y });
  const w = (a: number[], b: number[], g: number) => { const id = nuevoId(); p.paredes.push({ id, a: P(a), b: P(b), grosor: g, altura: 2.7, tipo: 'desconocida', estado: 'existente' }); return id; };
  const arriba = w([0, 0], [11.6, 0], 0.2), dcha = w([11.6, 0], [11.6, 4.6], 0.2); w([11.6, 4.6], [0, 5.6], 0.2); const izda = w([0, 5.6], [0, 0], 0.2);
  const d2 = w([3.35, 0], [3.35, 3.25], 0.1); w([0, 3.25], [3.35, 3.25], 0.1); const b = w([2.35, 3.25], [2.35, 5.4], 0.1), d1 = w([8.05, 0], [8.05, 4.9], 0.1); w([10.85, 2.35], [11.6, 2.35], 0.1);
  const h = (paredId: string, tipo: 'puerta' | 'ventana', pos: number, ancho: number, antepecho = 0) => p.huecos.push({ id: nuevoId(), paredId, tipo, pos, ancho, alto: tipo === 'puerta' ? 2.03 : 1.2, antepecho });
  h(arriba, 'ventana', 0.5, 1.4, 1); h(dcha, 'ventana', 0.75, 1, 1); h(izda, 'ventana', 0.7, 1.2, 1); h(d2, 'puerta', 0.82, 0.75); h(b, 'puerta', 0.3, 0.7); h(d1, 'puerta', 0.85, 0.75);
  const e = (nombre: string, tipo: 'dormitorio' | 'otro' | 'bano' | 'salon', v: number[][]) => p.estancias.push({ id: nuevoId(), nombre, tipo, puntos: v.map(P), suelo: 'madera', colorPared: '#f3efe6', sueloAntes: 'gres-gris', colorParedAntes: '#d9cfb8' });
  e('Dormitorio 1', 'dormitorio', [[8.1, 0.1], [10.8, 0.1], [10.8, 2.4], [11.5, 2.4], [11.5, 4.5], [8.1, 4.79]]);
  e('Armario', 'otro', [[10.8, 0.1], [11.5, 0.1], [11.5, 2.3], [10.8, 2.3]]);
  e('Baño', 'bano', [[0.1, 3.3], [2.3, 3.3], [2.3, 5.29], [0.1, 5.48]]);
  e('Salón y cocina', 'salon', [[3.4, 0.1], [8, 0.1], [8, 4.8], [2.4, 5.28], [2.4, 3.3], [3.4, 3.3]]);
  e('Dormitorio 2', 'dormitorio', [[0.1, 0.1], [3.3, 0.1], [3.3, 3.2], [0.1, 3.2]]);
  p.muebles.push({ id: nuevoId(), tipo: 'bajante', x: 0.19, y: 5.36, ancho: 0.15, fondo: 0.15, alto: 2.7, rot: 0 });
  return p;
}
