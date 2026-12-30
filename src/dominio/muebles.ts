/** Medidas habituales y coste de los muebles. Los precios son una horquilla publicada, siempre editables. */
import { ficha } from './catalogo';
import { estanciaEn } from './geometria';
import type { Mueble, Proyecto } from './tipos';

export const FUENTE_MUEBLES = { titulo: 'RealAdvisor, cuánto cuesta amueblar un piso (agosto de 2026)', url: 'https://realadvisor.es/es/blog/cuanto-cuesta-amueblar-un-piso' };
interface Horquilla { desde: number; hasta: number | null; nota?: string }
const APARATO: Horquilla = { desde: 300, hasta: 1000 };
/** Solo lo que da la fuente. Lo demás queda sin precio: lo pone el usuario. */
const HORQUILLAS: Record<string, Horquilla> = {
  sofa: { desde: 400, hasta: 2000 }, 'cama-doble': { desde: 300, hasta: 1000, nota: 'con colchón' }, cama: { desde: 300, hasta: 1000, nota: 'con colchón' },
  armario: { desde: 150, hasta: 1500 }, mesita: { desde: 50, hasta: 150, nota: 'con lámpara' }, espejo: { desde: 50, hasta: 150 },
  mesa: { desde: 150, hasta: null, nota: 'con las sillas' }, 'mesa-redonda': { desde: 150, hasta: null, nota: 'con las sillas' },
  frigorifico: APARATO, lavavajillas: APARATO, lavadora: APARATO, cocina: APARATO,
};
/** Van en el presupuesto de la obra: muebles de cocina, sanitarios e instalaciones. */
const EN_OBRA = ['mueble-bajo', 'mueble-alto', 'fregadero', 'lavabo', 'inodoro', 'ducha', 'banera', 'bide', 'bajante', 'llave', 'isla', 'columna', 'cesped', 'arbol', 'seto', 'valla', 'piscina'];

export interface LineaMueble { m: Mueble; nombre: string; sala: string; horquilla: Horquilla | null; /** Lo que suma: el precio del usuario o el más bajo de la horquilla. */ precio: number | null }
export function listaMuebles(p: Proyecto): LineaMueble[] {
  const conMesa = p.muebles.some((m) => m.tipo === 'mesa' || m.tipo === 'mesa-redonda');
  return p.muebles.filter((m) => !EN_OBRA.includes(m.tipo)).map((m) => {
    const horquilla = m.tipo === 'silla' && conMesa ? { desde: 0, hasta: null, nota: 'incluida con la mesa' } : HORQUILLAS[m.tipo] ?? null;
    return { m, nombre: ficha(m.tipo).nombre, sala: estanciaEn(m, p.estancias)?.nombre ?? 'Sin habitación', horquilla, precio: m.precio ?? horquilla?.desde ?? null };
  });
}
export function costeMuebles(p: Proyecto) {
  const l = listaMuebles(p).filter((x) => !x.m.tengo);
  return { total: l.reduce((s, x) => s + (x.precio ?? 0), 0), sinPrecio: l.filter((x) => x.precio === null).length, piezas: l.length };
}

/** Medidas que se encuentran en tiendas, en metros: ancho × fondo. */
export const MEDIDAS: Record<string, [string, number, number][]> = {
  'cama-doble': [['135 × 190', 1.35, 1.9], ['150 × 190', 1.5, 1.9], ['150 × 200', 1.5, 2], ['160 × 200', 1.6, 2], ['180 × 200', 1.8, 2]],
  cama: [['90 × 190', 0.9, 1.9], ['90 × 200', 0.9, 2], ['105 × 190', 1.05, 1.9]],
  sofa: [['2 plazas', 1.6, 0.9], ['3 plazas', 2.1, 0.9], ['4 plazas', 2.5, 0.95]],
  armario: [['1 puerta', 0.5, 0.6], ['2 puertas', 1, 0.6], ['3 puertas', 1.5, 0.6], ['4 puertas', 2, 0.6]],
  mesa: [['4 personas', 1.2, 0.75], ['4 a 6 personas', 1.4, 0.8], ['6 personas', 1.6, 0.9], ['8 personas', 2, 0.9]],
  'mesa-redonda': [['2 personas', 0.7, 0.7], ['4 personas', 1, 1], ['5 personas', 1.2, 1.2]],
  escritorio: [['Pequeño', 1, 0.5], ['Mediano', 1.2, 0.6], ['Grande', 1.4, 0.7]],
  alfombra: [['120 × 170', 1.7, 1.2], ['160 × 230', 2.3, 1.6], ['200 × 300', 3, 2]],
  tv: [['Pequeño', 1.2, 0.4], ['Mediano', 1.6, 0.4], ['Grande', 2, 0.4]],
  ducha: [['70 × 100', 0.7, 1], ['70 × 120', 0.7, 1.2], ['80 × 120', 0.8, 1.2], ['80 × 140', 0.8, 1.4]],
  frigorifico: [['Estrecho, 55', 0.55, 0.6], ['Normal, 60', 0.6, 0.65], ['Ancho, 70', 0.7, 0.7]],
  estanteria: [['Estrecha', 0.4, 0.3], ['Mediana', 0.8, 0.3], ['Ancha', 1.2, 0.3]],
};
