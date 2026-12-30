/** Estilos de decoración: colores y materiales, sin marcas ni precios. */
import { ficha } from './catalogo';
import type { Estancia, Mueble, Proyecto, Suelo } from './tipos';

export interface Paleta { madera: string; lacado: string; tela: string; textil: string; acento: string; metal: string; encimera: string; frentes: string }
export interface Estilo { id: string; nombre: string; frase: string; paleta: Paleta; suelo: Suelo; sueloHumedo: Suelo; pared: string; paredDormitorio: string; paredBano: string }

export const ESTILOS: Estilo[] = [
  { id: 'nordico', nombre: 'Nórdico', frase: 'Blanco, madera clara y mucha luz', suelo: 'madera', sueloHumedo: 'gres-claro', pared: '#f6f4ef', paredDormitorio: '#e6ebe8', paredBano: '#f2f4f2',
    paleta: { madera: '#d8b88a', lacado: '#f7f6f2', tela: '#b9bfc0', textil: '#efe9dd', acento: '#7f9a8c', metal: '#2f3436', encimera: '#d8b88a', frentes: '#f7f6f2' } },
  { id: 'japandi', nombre: 'Japandi', frase: 'Sereno, bajo y natural', suelo: 'madera', sueloHumedo: 'cemento', pared: '#efe9de', paredDormitorio: '#e2d8c8', paredBano: '#e6dfd3',
    paleta: { madera: '#b48a5e', lacado: '#e9e2d5', tela: '#cfc3ae', textil: '#f1ebdf', acento: '#6f7a5c', metal: '#2b2826', encimera: '#4a4640', frentes: '#b48a5e' } },
  { id: 'mediterraneo', nombre: 'Mediterráneo', frase: 'Cal, fibras y toques de azul', suelo: 'hidraulico', sueloHumedo: 'hidraulico', pared: '#fbf8f1', paredDormitorio: '#f3ece0', paredBano: '#eaf1f2',
    paleta: { madera: '#c39a68', lacado: '#fbfaf6', tela: '#efe6d5', textil: '#ffffff', acento: '#2f6f93', metal: '#8a6b45', encimera: '#efe9dc', frentes: '#dfe9ea' } },
  { id: 'industrial', nombre: 'Industrial', frase: 'Metal negro, cuero y madera oscura', suelo: 'roble-oscuro', sueloHumedo: 'cemento', pared: '#d9d6d0', paredDormitorio: '#c9c6c0', paredBano: '#cfcdc8',
    paleta: { madera: '#7a5236', lacado: '#4a4d4f', tela: '#8a5a3a', textil: '#d9d3c8', acento: '#b5562f', metal: '#1f2224', encimera: '#3a3c3d', frentes: '#3f4446' } },
  { id: 'moderno', nombre: 'Moderno', frase: 'Líneas limpias, grises y contraste', suelo: 'cemento', sueloHumedo: 'gres-gris', pared: '#f2f2f0', paredDormitorio: '#dfe2e4', paredBano: '#e9ebeb',
    paleta: { madera: '#8c7a68', lacado: '#fdfdfc', tela: '#5e676d', textil: '#e9eaea', acento: '#d09a2c', metal: '#9aa1a5', encimera: '#2f3335', frentes: '#e8eaea' } },
  { id: 'rustico', nombre: 'Rústico', frase: 'Madera maciza y colores de tierra', suelo: 'roble-oscuro', sueloHumedo: 'gres-claro', pared: '#f3eadb', paredDormitorio: '#ead9c3', paredBano: '#efe6d8',
    paleta: { madera: '#96683f', lacado: '#efe5d3', tela: '#a98b66', textil: '#f3e9d6', acento: '#8c3f2b', metal: '#4b3d31', encimera: '#7d5837', frentes: '#cdbb98' } },
];
export const ESTILO_BASE = ESTILOS[0];
export const estiloDe = (p: Pick<Proyecto, 'estilo'>) => ESTILOS.find((e) => e.id === p.estilo) ?? ESTILO_BASE;

/** Suelos y paredes del «después»; el «antes» no se toca. */
export function pintarEstancia(e: Estancia, s: Estilo) {
  const humeda = e.tipo === 'bano' || e.tipo === 'cocina' || e.tipo === 'terraza';
  e.suelo = humeda ? s.sueloHumedo : s.suelo;
  e.colorPared = e.tipo === 'bano' ? s.paredBano : e.tipo === 'dormitorio' ? s.paredDormitorio : s.pared;
}
export function aplicarEstilo(p: Proyecto, id: string) {
  const s = ESTILOS.find((e) => e.id === id); if (!s) return;
  p.estilo = s.id; p.estancias.forEach((e) => pintarEstancia(e, s));
  // El estilo manda: se quitan los colores puestos a mano. Se puede deshacer.
  p.muebles.forEach((m) => { delete m.color; delete m.partes; });
}

/** Material que manda en cada mueble: es el que cambia al elegir un color. */
export const PRINCIPAL: Record<string, keyof Paleta> = {
  'cama-doble': 'acento', cama: 'acento', sofa: 'tela', sillon: 'textil', armario: 'frentes', comoda: 'lacado', zapatero: 'lacado', estanteria: 'madera', mesita: 'madera', mesa: 'madera', 'mesa-redonda': 'madera', 'mesa-centro': 'madera',
  escritorio: 'madera', silla: 'madera', taburete: 'madera', tv: 'madera', alfombra: 'textil', cortina: 'textil', cuadro: 'acento', 'lampara-pie': 'textil', 'mueble-bajo': 'frentes', 'mueble-alto': 'frentes', fregadero: 'frentes', lavavajillas: 'frentes', cocina: 'frentes', lavabo: 'madera', espejo: 'madera',
  litera: 'madera', puf: 'textil', banco: 'textil', consola: 'madera', perchero: 'madera', 'lampara-techo': 'textil', listones: 'madera', isla: 'frentes', tumbona: 'textil', sombrilla: 'textil', toallero: 'metal', barbacoa: 'madera', valla: 'madera',
};
export const colorDe = (m: Pick<Mueble, 'tipo' | 'color'>, s: Estilo) => m.color ?? (PRINCIPAL[m.tipo] ? s.paleta[PRINCIPAL[m.tipo]] : ficha(m.tipo).color);
