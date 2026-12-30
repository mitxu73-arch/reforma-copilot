/** Proyectos de partida: vacío y piso de ejemplo (inventado). */
import { circuitosPorDefecto } from './electricidad';
import { generarPlan } from './planObra';
import { generarCompras, generarPartidas } from './presupuesto';
import { ALCANCES, hoy, nuevoId, VERSION_ESQUEMA, type Alcance, type Electrico, type Estancia, type Hueco, type Mueble, type Pared, type Proyecto, type Punto, type Tuberia } from './tipos';
import { ficha } from './catalogo';

export interface DatosNuevo { nombre: string; anio: number | null; alturaTecho: number; inicioObra: string; alcance: Alcance[] }
export const DATOS_NUEVO: DatosNuevo = { nombre: 'Mi reforma', anio: null, alturaTecho: 2.5, inicioObra: hoy(), alcance: [...ALCANCES] };

export function proyectoVacio(d: DatosNuevo): Proyecto {
  const p: Proyecto = {
    version: VERSION_ESQUEMA, id: nuevoId(), nombre: d.nombre.trim() || 'Mi reforma', creado: new Date().toISOString(), revision: 0, ejemplo: false,
    vivienda: { anio: d.anio, alturaTecho: d.alturaTecho, notas: '' }, alcance: d.alcance, fondo: null,
    paredes: [], huecos: [], estancias: [], electricos: [], circuitos: circuitosPorDefecto(), tuberias: [], muebles: [],
    partidas: [], compras: [], gastos: [], imprevistosPct: 15, ivaPct: 21, inicioObra: d.inicioObra, fases: [], tareas: [], fotos: [], comprobaciones: {},
  };
  return { ...p, ...generarPlan(p) };
}

/** Piso ficticio de unos 65 m²: salón, cocina que se abre, dos dormitorios y baño. */
export function proyectoEjemplo(d: DatosNuevo): Proyecto {
  const p = proyectoVacio(d);
  p.ejemplo = true;
  const h = d.alturaTecho;
  const w = (x1: number, y1: number, x2: number, y2: number, ext = false, estado: Pared['estado'] = 'existente'): Pared => {
    const n: Pared = { id: nuevoId(), a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, grosor: ext ? 0.25 : 0.1, altura: h, tipo: ext ? 'carga' : 'tabique', estado };
    p.paredes.push(n); return n;
  };
  const hueco = (pared: Pared, tipo: Hueco['tipo'], pos: number, ancho: number) =>
    p.huecos.push({ id: nuevoId(), paredId: pared.id, tipo, pos, ancho, alto: tipo === 'puerta' ? 2.05 : 1.2, antepecho: tipo === 'puerta' ? 0 : 1 });
  const norte = w(0, 0, 9.4, 0, true), este = w(9.4, 0, 9.4, 7.1, true), sur = w(9.4, 7.1, 0, 7.1, true), oeste = w(0, 7.1, 0, 0, true);
  const central = w(4.8, 0, 4.8, 7.1), pasN = w(4.8, 3.2, 9.4, 3.2), pasS = w(4.8, 4.3, 9.4, 4.3), bano = w(6.8, 4.3, 6.8, 7.1);
  const cocina = w(0, 4.3, 4.8, 4.3, false, 'demoler');
  hueco(norte, 'ventana', 0.24, 1.8); hueco(norte, 'ventana', 0.76, 1.4); hueco(oeste, 'ventana', 0.2, 1.2);
  hueco(sur, 'ventana', 0.14, 1.2); hueco(sur, 'ventana', 0.38, 0.6); hueco(este, 'puerta', 0.53, 0.9);
  hueco(central, 'puerta', 0.53, 0.8); hueco(pasN, 'puerta', 0.35, 0.75); hueco(pasS, 'puerta', 0.22, 0.7); hueco(pasS, 'puerta', 0.7, 0.75); hueco(cocina, 'puerta', 0.75, 0.75);
  void bano;

  const est = (nombre: string, tipo: Estancia['tipo'], x0: number, y0: number, x1: number, y1: number, suelo: Estancia['suelo'], colorPared: string) =>
    p.estancias.push({ id: nuevoId(), nombre, tipo, puntos: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], suelo, colorPared, sueloAntes: 'gres-gris', colorParedAntes: '#d9cfb8' });
  est('Salón', 'salon', 0, 0, 4.8, 4.3, 'madera', '#f1eee6'); est('Cocina abierta', 'cocina', 0, 4.3, 4.8, 7.1, 'madera', '#e4ebe6');
  est('Dormitorio principal', 'dormitorio', 4.8, 0, 9.4, 3.2, 'madera', '#e3e8ee'); est('Pasillo', 'pasillo', 4.8, 3.2, 9.4, 4.3, 'madera', '#f1eee6');
  est('Baño', 'bano', 4.8, 4.3, 6.8, 7.1, 'gres-claro', '#dfe9e8'); est('Dormitorio 2', 'dormitorio', 6.8, 4.3, 9.4, 7.1, 'madera', '#efe7dc');

  const m = (tipo: string, x: number, y: number, rot = 0, extra: Partial<Mueble> = {}) => {
    const f = ficha(tipo);
    p.muebles.push({ id: nuevoId(), tipo, x, y, ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot, ...extra });
  };
  m('sofa', 2.2, 3.3); m('tv', 2.2, 0.4, 180); m('mesa', 3.6, 4.7, 90); m('silla', 2.85, 4.5, 90); m('silla', 4.3, 4.5, 270);
  m('fregadero', 4.2, 6.65); m('lavavajillas', 3.5, 6.65); m('lavadora', 2.9, 6.65); m('cocina', 2.2, 6.65); m('mueble-bajo', 1.2, 6.65); m('frigorifico', 0.5, 5.5, 90);
  m('cama-doble', 7.6, 1.2, 180); m('armario', 5.2, 1.2, 90); m('cama', 8.8, 5.9); m('escritorio', 7.7, 6.65);
  m('ducha', 5.35, 6.35, 0, { ancho: 0.8 }); m('inodoro', 5.2, 5.2, 90); m('lavabo', 6.45, 5.2, 270); m('bajante', 4.95, 5.6); m('termo', 0.35, 4.75); m('llave', 0.25, 5.0);

  const e = (tipo: Electrico['tipo'], x: number, y: number, altura: number, circuito: Electrico['circuito']) => p.electricos.push({ id: nuevoId(), tipo, x, y, altura, circuito });
  e('cuadro', 9.2, 3.45, 1.6, null);
  const techo = h - 0.05;
  for (const [x, y] of [[1.4, 2.1], [3.4, 2.1], [1.4, 5.7], [3.4, 5.7], [6, 1.6], [8.2, 1.6], [7.1, 3.75], [5.8, 5.2], [8.1, 5.7]]) e('luz', x, y, techo, 'C1');
  for (const [x, y] of [[4.65, 4.15], [6, 3.05], [6.2, 4.45], [7.6, 4.45], [9.2, 4.15]]) e('interruptor', x, y, 1.1, 'C1');
  for (const [x, y] of [[0.2, 0.7], [1.6, 0.2], [2.9, 0.2], [4.65, 1.2], [6.5, 0.2], [8.7, 0.2], [4.95, 2.6], [6.95, 5.2], [9.2, 4.9], [7.3, 6.9], [7.5, 3.3]]) e('enchufe', x, y, 0.3, 'C2');
  e('enchufe', 0.2, 5.75, 0.6, 'C2'); e('enchufe', 2.2, 6.9, 2.1, 'C2'); e('toma25', 2.2, 6.9, 0.5, 'C3');
  e('enchufe', 3.5, 6.9, 0.5, 'C4'); e('enchufe', 2.9, 6.9, 0.5, 'C4'); e('enchufe', 0.6, 4.65, 1.8, 'C4');
  e('enchufe', 0.9, 6.9, 1.2, 'C5'); e('enchufe', 1.6, 6.9, 1.2, 'C5'); e('enchufe', 3.2, 6.9, 1.2, 'C5'); e('enchufe', 6.65, 4.75, 1.2, 'C5');

  const t = (red: Tuberia['red'], puntos: [number, number][], diametro: number, altura: number, pendiente = 2.5) =>
    p.tuberias.push({ id: nuevoId(), red, puntos: puntos.map(([x, y]): Punto => ({ x, y })), material: red === 'desague' ? 'PVC' : 'PEX', diametro, altura, pendiente });
  // Cocina: tubos bajos por detrás de los muebles. Baño: por falso techo, con bajadas verticales que no se dibujan.
  t('fria', [[0.25, 5], [0.12, 5], [0.12, 6.98], [2.9, 6.98], [3.5, 6.98], [4.2, 6.98]], 20, 0.05);
  t('caliente', [[0.35, 4.9], [0.2, 4.9], [0.2, 6.92], [4.2, 6.92]], 16, 0.15);
  t('fria', [[0.25, 5], [5.2, 5], [5.6, 5], [6.45, 5]], 20, 2.35); t('fria', [[5.6, 5], [5.6, 5.8]], 16, 2.35);
  t('caliente', [[0.35, 4.9], [0.35, 5.1], [5.7, 5.1], [6.45, 5.1]], 20, 2.25); t('caliente', [[5.7, 5.1], [5.7, 5.8]], 16, 2.25);
  t('desague', [[5.1, 5.35], [4.95, 5.6]], 110, -0.08, 2); t('desague', [[5.35, 6], [4.95, 5.6]], 50, -0.05, 3);
  t('desague', [[6.4, 5.35], [5.9, 5.6], [4.95, 5.6]], 40, -0.05, 3); t('desague', [[2.9, 6.8], [3.5, 6.8], [4.2, 6.8], [4.7, 6.8], [4.95, 5.6]], 50, 0.08, 3);

  p.partidas = generarPartidas(p);
  p.compras = generarCompras(p);
  Object.assign(p, generarPlan(p));
  return p;
}
