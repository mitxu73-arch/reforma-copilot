/** Modelos de cada mueble, acabados y nombre de sus partes. Medidas habituales y editables, en metros. */
import type { Paleta } from './estilos';

export interface Modelo { /** Vacío: el de siempre. */ id: string; nombre: string; ancho?: number; fondo?: number; alto?: number; z?: number }
export type Parte = keyof Paleta;

const CAMAS: Modelo[] = [{ id: '', nombre: 'Con patas' }, { id: 'tapizada', nombre: 'Cabecero acolchado' }, { id: 'canape', nombre: 'Canapé con arcón' }, { id: 'listones', nombre: 'Cabecero de listones' }];
export const MODELOS: Record<string, Modelo[]> = {
  sofa: [{ id: '', nombre: 'Clásico' }, { id: 'chaise', nombre: 'Con chaise longue', ancho: 2.6, fondo: 1.55 }, { id: 'patas', nombre: 'Ligero, de patas altas' }, { id: 'modular', nombre: 'Bajo y sin brazos', ancho: 2.4, fondo: 1, alto: 0.68 }],
  sillon: [{ id: '', nombre: 'Clásico' }, { id: 'huevo', nombre: 'Envolvente', ancho: 0.85, fondo: 0.8, alto: 1.05 }, { id: 'madera', nombre: 'De madera', ancho: 0.7, fondo: 0.78, alto: 0.8 }, { id: 'barril', nombre: 'Redondo', ancho: 0.78, fondo: 0.76, alto: 0.72 }, { id: 'orejero', nombre: 'Orejero', ancho: 0.76, fondo: 0.84, alto: 1.05 }, { id: 'mecedora', nombre: 'Mecedora', ancho: 0.66, fondo: 0.9, alto: 0.95 }],
  'cama-doble': CAMAS, cama: CAMAS,
  silla: [{ id: '', nombre: 'De madera' }, { id: 'tapizada', nombre: 'Tapizada', ancho: 0.5, fondo: 0.55, alto: 0.84 }, { id: 'concha', nombre: 'De carcasa', ancho: 0.47, fondo: 0.53, alto: 0.82 }, { id: 'oficina', nombre: 'De oficina', ancho: 0.62, fondo: 0.62, alto: 1.1 }],
  mesa: [{ id: '', nombre: 'De madera' }, { id: 'industrial', nombre: 'Patas de metal' }, { id: 'cristal', nombre: 'De cristal' }, { id: 'caballetes', nombre: 'Con caballetes' }],
  'mesa-redonda': [{ id: '', nombre: 'De madera' }, { id: 'tulipan', nombre: 'Pie blanco', ancho: 1, fondo: 1 }],
  'mesa-centro': [{ id: '', nombre: 'Con balda' }, { id: 'redonda', nombre: 'Redonda', ancho: 0.8, fondo: 0.8, alto: 0.38 }, { id: 'nido', nombre: 'Dos mesas nido', ancho: 1, fondo: 0.65, alto: 0.42 }, { id: 'bloque', nombre: 'De una pieza', ancho: 0.9, fondo: 0.6, alto: 0.34 }],
  escritorio: [{ id: '', nombre: 'Con patas' }, { id: 'cajones', nombre: 'Con cajonera' }],
  estanteria: [{ id: '', nombre: 'De madera' }, { id: 'metal', nombre: 'Metal y madera' }, { id: 'cubos', nombre: 'De cubos', ancho: 1.1, fondo: 0.38, alto: 1.1 }],
  armario: [{ id: '', nombre: 'Puertas abatibles' }, { id: 'corredera', nombre: 'Correderas con espejo' }, { id: 'abierto', nombre: 'Vestidor abierto' }],
  tv: [{ id: '', nombre: 'Con patas' }, { id: 'flotante', nombre: 'Colgado de la pared' }],
  alfombra: [{ id: '', nombre: 'Con cenefa' }, { id: 'redonda', nombre: 'Redonda', ancho: 1.6, fondo: 1.6 }, { id: 'rayas', nombre: 'De rayas' }, { id: 'rombos', nombre: 'De rombos' }, { id: 'lisa', nombre: 'Lisa' }],
  planta: [{ id: '', nombre: 'Ficus' }, { id: 'olivo', nombre: 'Olivo', ancho: 0.6, fondo: 0.6, alto: 1.7 }, { id: 'cactus', nombre: 'Cactus', ancho: 0.35, fondo: 0.35, alto: 0.9 }, { id: 'sansevieria', nombre: 'Lengua de suegra', ancho: 0.35, fondo: 0.35, alto: 0.85 }],
  'lampara-pie': [{ id: '', nombre: 'De pie' }, { id: 'arco', nombre: 'De arco', ancho: 1.2, fondo: 0.4, alto: 1.95 }, { id: 'tripode', nombre: 'De trípode', ancho: 0.55, fondo: 0.55, alto: 1.5 }],
  cuadro: [{ id: '', nombre: 'Abstracto' }, { id: 'trio', nombre: 'Tres láminas', ancho: 1.3 }, { id: 'paisaje', nombre: 'Paisaje', ancho: 1.1, alto: 0.7 }],
  espejo: [{ id: '', nombre: 'De cuerpo entero' }, { id: 'redondo', nombre: 'Redondo', ancho: 0.7, alto: 0.7, z: 1.15 }],
  cortina: [{ id: '', nombre: 'Cortinas' }, { id: 'estor', nombre: 'Estor', ancho: 1.3, fondo: 0.06, alto: 1.4, z: 0.95 }],
  lavabo: [{ id: '', nombre: 'Con mueble' }, { id: 'doble', nombre: 'De dos senos', ancho: 1.2, fondo: 0.46 }, { id: 'pie', nombre: 'De pedestal', ancho: 0.55, fondo: 0.45 }],
  frigorifico: [{ id: '', nombre: 'Combi' }, { id: 'americano', nombre: 'Americano', ancho: 0.91, fondo: 0.72, alto: 1.78 }],
};
export const modeloDe = (tipo: string, id?: string) => MODELOS[tipo]?.find((x) => x.id === (id ?? ''));

/** Maderas corrientes, para elegir por su nombre. */
export const MADERAS: [string, string][] = [['roble', '#d0a873'], ['haya', '#dfbf93'], ['fresno blanqueado', '#e6d8c0'], ['nogal', '#7d5638'], ['wengué', '#46342a'], ['blanco', '#f7f6f2'], ['negro', '#2b2c2c']];
export const ACABADOS = { tela: 'Tela', piel: 'Piel', terciopelo: 'Terciopelo', pelo: 'Borreguito', madera: 'Madera', lacado: 'Lacado liso', piedra: 'Piedra' } as const;
export type Acabado = keyof typeof ACABADOS;
/** Cada acabado solo sustituye a los de su familia: una pata no puede ser de terciopelo. */
export const FAMILIA: Record<Parte, Acabado[]> = { tela: ['tela', 'piel', 'terciopelo', 'pelo'], textil: ['tela', 'piel', 'terciopelo', 'pelo'], acento: ['tela', 'piel', 'terciopelo', 'pelo'], madera: ['madera', 'lacado'], lacado: ['lacado', 'madera'], frentes: ['lacado', 'madera'], encimera: ['piedra', 'madera'], metal: [] };

const NOMBRE_PARTE: Record<Parte, string> = { tela: 'Tapizado', textil: 'Tejido', acento: 'Detalles', madera: 'Madera', lacado: 'Frentes', frentes: 'Puertas', encimera: 'Encimera', metal: 'Metal' };
const CAMA = { acento: 'Manta', textil: 'Edredón', tela: 'Cabecero y cojines', madera: 'Estructura' };
const PROPIOS: Record<string, Partial<Record<Parte, string>>> = {
  sofa: { acento: 'Cojines', textil: 'Manta', madera: 'Patas' }, sillon: { textil: 'Tapizado', madera: 'Patas y estructura', acento: 'Cojín' }, 'cama-doble': CAMA, cama: CAMA, litera: CAMA, silla: { textil: 'Asiento' }, puf: { textil: 'Tapizado' }, alfombra: { textil: 'Fondo', acento: 'Dibujo' },
  cortina: { textil: 'Tela' }, cuadro: { madera: 'Marco' }, espejo: { madera: 'Marco' }, 'lampara-pie': { textil: 'Pantalla' }, 'lampara-techo': { textil: 'Pantalla' }, estanteria: { textil: 'Cajas', acento: 'Libros', tela: 'Libros y cajas', lacado: 'Otros libros' }, banco: { textil: 'Asiento' }, tumbona: { textil: 'Colchoneta' }, sombrilla: { textil: 'Lona' },
};
export const nombreParte = (tipo: string, k: Parte) => PROPIOS[tipo]?.[k] ?? NOMBRE_PARTE[k];
