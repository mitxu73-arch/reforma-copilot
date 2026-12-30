/** Catálogo de muebles y aparatos. Medidas habituales y editables, en metros. */
import type { TipoElectrico } from './tipos';

export interface FichaMueble { tipo: string; nombre: string; corto?: string; capa: 'mobiliario' | 'fontaneria'; ancho: number; fondo: number; alto: number; color: string; z?: number;
  /** Grupo del catálogo visual. */ grupo?: Grupo;
  /** Va con la espalda pegada a la pared. */ pared?: boolean;
  /** No estorba al paso: alfombras, cuadros, lámparas de techo… */ libre?: boolean }
export const GRUPOS = { dormir: 'Dormir', estar: 'Salón', comer: 'Comer y trabajar', guardar: 'Guardar', deco: 'Decoración', cocina: 'Cocina', bano: 'Baño', obra: 'Clima y obra', exterior: 'Terraza y jardín' } as const;
export type Grupo = keyof typeof GRUPOS

export const CATALOGO: FichaMueble[] = [
  { tipo: 'lavabo', nombre: 'Lavabo', capa: 'fontaneria', ancho: 0.6, fondo: 0.45, alto: 0.85, color: '#f4f6f6', grupo: 'bano', pared: true },
  { tipo: 'inodoro', nombre: 'Inodoro', capa: 'fontaneria', ancho: 0.38, fondo: 0.65, alto: 0.4, color: '#f4f6f6', grupo: 'bano', pared: true },
  { tipo: 'ducha', nombre: 'Plato de ducha', corto: 'Ducha', capa: 'fontaneria', ancho: 0.8, fondo: 1.2, alto: 0.06, color: '#e6ecec', grupo: 'bano', pared: true },
  { tipo: 'banera', nombre: 'Bañera', capa: 'fontaneria', ancho: 0.7, fondo: 1.6, alto: 0.55, color: '#f4f6f6', grupo: 'bano', pared: true },
  { tipo: 'bide', nombre: 'Bidé', capa: 'fontaneria', ancho: 0.36, fondo: 0.55, alto: 0.4, color: '#f4f6f6', grupo: 'bano', pared: true },
  { tipo: 'fregadero', nombre: 'Mueble con fregadero', corto: 'Fregadero', capa: 'fontaneria', ancho: 0.8, fondo: 0.6, alto: 0.9, color: '#c9ced0', grupo: 'cocina', pared: true },
  { tipo: 'lavavajillas', nombre: 'Lavavajillas', corto: 'Lavavaj.', capa: 'fontaneria', ancho: 0.6, fondo: 0.6, alto: 0.85, color: '#d8dcde', grupo: 'cocina', pared: true },
  { tipo: 'lavadora', nombre: 'Lavadora', capa: 'fontaneria', ancho: 0.6, fondo: 0.6, alto: 0.85, color: '#eceff0', grupo: 'cocina', pared: true },
  { tipo: 'termo', nombre: 'Termo eléctrico', corto: 'Termo', capa: 'fontaneria', ancho: 0.45, fondo: 0.45, alto: 0.8, color: '#f0f0ee', z: 1.4, grupo: 'cocina', pared: true },
  { tipo: 'bajante', nombre: 'Bajante', capa: 'fontaneria', ancho: 0.15, fondo: 0.15, alto: 2.5, color: '#8b9296' },
  { tipo: 'llave', nombre: 'Llave general de agua', capa: 'fontaneria', ancho: 0.15, fondo: 0.15, alto: 0.15, color: '#2563a8', z: 0.5 },
  { tipo: 'cama-doble', nombre: 'Cama doble', capa: 'mobiliario', ancho: 1.5, fondo: 2, alto: 0.5, color: '#b9c4cc', grupo: 'dormir', pared: true },
  { tipo: 'cama', nombre: 'Cama individual', corto: 'Cama', capa: 'mobiliario', ancho: 0.9, fondo: 2, alto: 0.5, color: '#b9c4cc', grupo: 'dormir', pared: true },
  { tipo: 'armario', nombre: 'Armario', capa: 'mobiliario', ancho: 1.8, fondo: 0.6, alto: 2.3, color: '#d9d2c3', grupo: 'guardar', pared: true },
  { tipo: 'sofa', nombre: 'Sofá', capa: 'mobiliario', ancho: 2.1, fondo: 0.9, alto: 0.75, color: '#7f94a0', grupo: 'estar', pared: true },
  { tipo: 'mesa', nombre: 'Mesa de comedor', corto: 'Mesa', capa: 'mobiliario', ancho: 1.4, fondo: 0.8, alto: 0.75, color: '#b08d63', grupo: 'comer' },
  { tipo: 'silla', nombre: 'Silla', capa: 'mobiliario', ancho: 0.45, fondo: 0.45, alto: 0.85, color: '#8d7350', grupo: 'comer' },
  { tipo: 'escritorio', nombre: 'Escritorio', capa: 'mobiliario', ancho: 1.2, fondo: 0.6, alto: 0.75, color: '#b08d63', grupo: 'comer', pared: true },
  { tipo: 'mueble-bajo', nombre: 'Mueble bajo de cocina', corto: 'Mueble bajo', capa: 'mobiliario', ancho: 1.2, fondo: 0.6, alto: 0.9, color: '#dfe3e1', grupo: 'cocina', pared: true },
  { tipo: 'mueble-alto', nombre: 'Mueble alto de cocina', corto: 'Mueble alto', capa: 'mobiliario', ancho: 1.2, fondo: 0.35, alto: 0.7, color: '#dfe3e1', z: 1.45, grupo: 'cocina', pared: true },
  { tipo: 'cocina', nombre: 'Placa y horno', corto: 'Placa', capa: 'mobiliario', ancho: 0.6, fondo: 0.6, alto: 0.9, color: '#3a4246', grupo: 'cocina', pared: true },
  { tipo: 'frigorifico', nombre: 'Frigorífico', capa: 'mobiliario', ancho: 0.6, fondo: 0.65, alto: 1.9, color: '#c9ced0', grupo: 'cocina', pared: true },
  { tipo: 'tv', nombre: 'Mueble de TV', corto: 'TV', capa: 'mobiliario', ancho: 1.6, fondo: 0.4, alto: 0.5, color: '#8d7350', grupo: 'estar', pared: true },
  { tipo: 'mesita', nombre: 'Mesita de noche', corto: 'Mesita', capa: 'mobiliario', ancho: 0.45, fondo: 0.4, alto: 0.5, color: '#c9a877', grupo: 'dormir', pared: true },
  { tipo: 'comoda', nombre: 'Cómoda', capa: 'mobiliario', ancho: 1.1, fondo: 0.45, alto: 0.8, color: '#d9d2c3', grupo: 'guardar', pared: true },
  { tipo: 'estanteria', nombre: 'Estantería', capa: 'mobiliario', ancho: 0.8, fondo: 0.3, alto: 1.8, color: '#c9a877', grupo: 'guardar', pared: true },
  { tipo: 'zapatero', nombre: 'Zapatero estrecho', corto: 'Zapatero', capa: 'mobiliario', ancho: 0.8, fondo: 0.25, alto: 1, color: '#d9d2c3', grupo: 'guardar', pared: true },
  { tipo: 'sillon', nombre: 'Sillón', capa: 'mobiliario', ancho: 0.75, fondo: 0.8, alto: 0.8, color: '#c8b9a0', grupo: 'estar' },
  { tipo: 'mesa-centro', nombre: 'Mesa de centro', corto: 'Mesa', capa: 'mobiliario', ancho: 0.9, fondo: 0.5, alto: 0.4, color: '#c9a877', grupo: 'estar' },
  { tipo: 'taburete', nombre: 'Taburete alto', corto: 'Taburete', capa: 'mobiliario', ancho: 0.38, fondo: 0.38, alto: 0.7, color: '#c9a877', grupo: 'comer' },
  { tipo: 'mesa-redonda', nombre: 'Mesa redonda', corto: 'Mesa', capa: 'mobiliario', ancho: 0.9, fondo: 0.9, alto: 0.75, color: '#c9a877', grupo: 'comer' },
  { tipo: 'alfombra', nombre: 'Alfombra', capa: 'mobiliario', ancho: 2, fondo: 1.4, alto: 0.015, color: '#e4ddd0', grupo: 'deco', libre: true },
  { tipo: 'planta', nombre: 'Planta', capa: 'mobiliario', ancho: 0.4, fondo: 0.4, alto: 1.3, color: '#5f8059', grupo: 'deco' },
  { tipo: 'lampara-pie', nombre: 'Lámpara de pie', corto: 'Lámpara', capa: 'mobiliario', ancho: 0.4, fondo: 0.4, alto: 1.55, color: '#f3ead8', grupo: 'deco' },
  { tipo: 'cuadro', nombre: 'Cuadro', capa: 'mobiliario', ancho: 0.9, fondo: 0.05, alto: 0.6, color: '#d8c9b4', z: 1.15, grupo: 'deco', pared: true, libre: true },
  { tipo: 'espejo', nombre: 'Espejo', capa: 'mobiliario', ancho: 0.6, fondo: 0.05, alto: 1.5, color: '#cfe0e4', z: 0.3, grupo: 'deco', pared: true, libre: true },
  { tipo: 'cortina', nombre: 'Cortinas', capa: 'mobiliario', ancho: 1.6, fondo: 0.1, alto: 2.3, color: '#f1ece2', z: 0.05, grupo: 'deco', pared: true, libre: true },
  { tipo: 'litera', nombre: 'Litera', capa: 'mobiliario', ancho: 1, fondo: 2, alto: 1.65, color: '#c9a877', grupo: 'dormir', pared: true },
  { tipo: 'puf', nombre: 'Puf', capa: 'mobiliario', ancho: 0.5, fondo: 0.5, alto: 0.42, color: '#c8b9a0', grupo: 'estar' },
  { tipo: 'banco', nombre: 'Banco tapizado', corto: 'Banco', capa: 'mobiliario', ancho: 1.2, fondo: 0.4, alto: 0.46, color: '#c9a877', grupo: 'estar', pared: true },
  { tipo: 'consola', nombre: 'Consola de entrada', corto: 'Consola', capa: 'mobiliario', ancho: 1, fondo: 0.32, alto: 0.8, color: '#c9a877', grupo: 'guardar', pared: true },
  { tipo: 'perchero', nombre: 'Perchero de pared', corto: 'Perchero', capa: 'mobiliario', ancho: 0.8, fondo: 0.16, alto: 0.8, color: '#c9a877', z: 1, grupo: 'guardar', pared: true, libre: true },
  { tipo: 'lampara-techo', nombre: 'Lámpara colgante', corto: 'Lámpara', capa: 'mobiliario', ancho: 0.45, fondo: 0.45, alto: 0.9, color: '#f3ead8', z: 1.6, grupo: 'deco', libre: true },
  { tipo: 'listones', nombre: 'Panel de listones', corto: 'Listones', capa: 'mobiliario', ancho: 1.2, fondo: 0.04, alto: 2.4, color: '#c9a877', z: 0.05, grupo: 'deco', pared: true, libre: true },
  { tipo: 'isla', nombre: 'Isla de cocina', corto: 'Isla', capa: 'mobiliario', ancho: 1.6, fondo: 0.9, alto: 0.92, color: '#dfe3e1', grupo: 'cocina' },
  { tipo: 'campana', nombre: 'Campana extractora', corto: 'Campana', capa: 'mobiliario', ancho: 0.6, fondo: 0.48, alto: 0.85, color: '#c9ced0', z: 1.6, grupo: 'cocina', pared: true, libre: true },
  { tipo: 'toallero', nombre: 'Radiador toallero', corto: 'Toallero', capa: 'mobiliario', ancho: 0.5, fondo: 0.08, alto: 1.1, color: '#c9ced0', z: 0.7, grupo: 'bano', pared: true, libre: true },
  { tipo: 'radiador', nombre: 'Radiador', capa: 'mobiliario', ancho: 0.8, fondo: 0.1, alto: 0.6, color: '#f4f6f6', z: 0.12, grupo: 'obra', pared: true, libre: true },
  { tipo: 'aire', nombre: 'Aire acondicionado', corto: 'Aire', capa: 'mobiliario', ancho: 0.85, fondo: 0.22, alto: 0.3, color: '#f4f6f6', z: 2.08, grupo: 'obra', pared: true, libre: true },
  { tipo: 'columna', nombre: 'Columna o pilar', corto: 'Columna', capa: 'mobiliario', ancho: 0.3, fondo: 0.3, alto: 2.5, color: '#d9d6cf', grupo: 'obra' },
  { tipo: 'tumbona', nombre: 'Tumbona', capa: 'mobiliario', ancho: 0.65, fondo: 1.9, alto: 0.35, color: '#c9a877', grupo: 'exterior' },
  { tipo: 'sombrilla', nombre: 'Sombrilla', capa: 'mobiliario', ancho: 2, fondo: 2, alto: 2.3, color: '#efe9dd', grupo: 'exterior', libre: true },
  { tipo: 'barbacoa', nombre: 'Barbacoa', capa: 'mobiliario', ancho: 0.6, fondo: 0.55, alto: 0.95, color: '#3a4246', grupo: 'exterior' },
  { tipo: 'cesped', nombre: 'Césped', capa: 'mobiliario', ancho: 4, fondo: 3, alto: 0.03, color: '#7fa05a', grupo: 'exterior', libre: true },
  { tipo: 'arbol', nombre: 'Árbol', capa: 'mobiliario', ancho: 2.2, fondo: 2.2, alto: 3.4, color: '#5f8059', grupo: 'exterior' },
  { tipo: 'seto', nombre: 'Seto', capa: 'mobiliario', ancho: 2, fondo: 0.5, alto: 1.2, color: '#5f8059', grupo: 'exterior' },
  { tipo: 'valla', nombre: 'Valla de madera', corto: 'Valla', capa: 'mobiliario', ancho: 2, fondo: 0.08, alto: 1.5, color: '#c9a877', grupo: 'exterior' },
  { tipo: 'piscina', nombre: 'Piscina', capa: 'mobiliario', ancho: 5, fondo: 2.8, alto: 0.12, color: '#6fb4c9', grupo: 'exterior' },
];
/** Altura a la que cuelga: la que haya puesto el usuario o la habitual. */
export const alturaDe = (m: { tipo: string; z?: number }) => m.z ?? ficha(m.tipo).z ?? 0;

export const ficha = (tipo: string): FichaMueble =>
  CATALOGO.find((c) => c.tipo === tipo) ?? { tipo, nombre: tipo, capa: 'mobiliario', ancho: 1, fondo: 1, alto: 1, color: '#a8b0b4' };

export const ELECTRICOS: Record<TipoElectrico, { nombre: string; altura: number; siglas: string }> = {
  enchufe: { nombre: 'Enchufe 16 A', altura: 0.3, siglas: 'E' },
  toma25: { nombre: 'Toma cocina 25 A', altura: 0.5, siglas: '25' },
  interruptor: { nombre: 'Interruptor', altura: 1.1, siglas: 'I' },
  conmutador: { nombre: 'Conmutador', altura: 1.1, siglas: 'Cn' },
  luz: { nombre: 'Punto de luz', altura: 2.45, siglas: 'L' },
  cuadro: { nombre: 'Cuadro eléctrico', altura: 1.6, siglas: 'CG' },
  caja: { nombre: 'Caja de registro', altura: 2.2, siglas: 'R' },
};

export const NOMBRE_ESTANCIA = {
  salon: 'Salón', cocina: 'Cocina', dormitorio: 'Dormitorio', bano: 'Baño', pasillo: 'Pasillo',
  vestibulo: 'Vestíbulo', terraza: 'Terraza', otro: 'Otra',
} as const;
export const NOMBRE_GREMIO = {
  demolicion: 'Demolición', albanileria: 'Albañilería', electricidad: 'Electricidad', fontaneria: 'Fontanería', acabados: 'Acabados',
} as const;
export const NOMBRE_RED = { fria: 'Agua fría', caliente: 'Agua caliente', desague: 'Desagüe' } as const;
/**
 * Agua en azul, rojo y gris; los circuitos usan otros tonos (ver DATOS_CIRCUITO).
 * Además, en 3D los tubos son continuos y los cables discontinuos, para no depender del color.
 */
export const COLOR_RED = { fria: '#1f6fd6', caliente: '#d92d20', desague: '#59636b' } as const;
/** Texto negro o blanco, el que mejor se lea sobre el color. */
export const textoSobre = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#14252b' : '#ffffff';
};
export const NOMBRE_SUELO = {
  madera: 'Madera clara', 'roble-oscuro': 'Roble oscuro', 'gres-claro': 'Gres claro', 'gres-gris': 'Gres gris',
  cemento: 'Microcemento', hidraulico: 'Baldosa hidráulica',
} as const;
