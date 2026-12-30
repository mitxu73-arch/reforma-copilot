import { describe, expect, test } from 'vitest';
import { amueblar } from './diseno';
import { guardarDiseno, disenoActual, MAX_DISENOS, ponerDiseno } from './disenos';
import { aplicarEstilo } from './estilos';
import { cocinasDe, estanciaSolapada, estanciasRepetidas } from './geometria';
import { costeMuebles, listaMuebles } from './muebles';
import { piso } from './piso.prueba';
import { generarPartidas } from './presupuesto';
import { esquemaProyecto } from './tipos';

describe('diseños guardados', () => {
  test('se vuelve al guardado sin perder precios ni paredes', () => {
    const p = piso(); aplicarEstilo(p, 'nordico'); amueblar(p); const paredes = JSON.stringify(p.paredes), n = p.muebles.length, a = guardarDiseno(p)!; expect(a.nombre).toBe('Nórdico'); expect(disenoActual(p)?.id).toBe(a.id);
    aplicarEstilo(p, 'moderno'); expect(disenoActual(p)).toBeUndefined(); const sofa = p.muebles.find((m) => m.tipo === 'sofa')!; sofa.precio = 350; p.muebles = p.muebles.filter((m) => m.tipo !== 'planta');
    expect(ponerDiseno(p, a.id)).toBe(true); expect(p.estilo).toBe('nordico'); expect(p.muebles).toHaveLength(n); expect(p.muebles.find((m) => m.id === sofa.id)!.precio).toBe(350); expect(disenoActual(p)?.id).toBe(a.id); expect(JSON.stringify(p.paredes)).toBe(paredes); esquemaProyecto.parse(p);
  });
  test('nombres distintos y tope', () => { const p = piso(); for (let i = 0; i < MAX_DISENOS; i++) expect(guardarDiseno(p)).toBeTruthy(); expect(guardarDiseno(p)).toBeNull(); expect(new Set(p.disenos!.map((d) => d.nombre)).size).toBe(MAX_DISENOS); });
});
describe('coste de los muebles', () => {
  test('suma lo más bajo, respeta el precio propio y lo que ya se tiene', () => {
    const p = piso(); amueblar(p); const antes = costeMuebles(p), sofa = p.muebles.find((m) => m.tipo === 'sofa')!; expect(antes.sinPrecio).toBeGreaterThan(0); expect(listaMuebles(p).some((x) => x.m.tipo === 'inodoro' || x.m.tipo === 'mueble-bajo')).toBe(false);
    sofa.precio = 500; expect(costeMuebles(p).total).toBe(antes.total + 100); sofa.tengo = true; expect(costeMuebles(p).total).toBe(antes.total - 400); expect(costeMuebles(p).piezas).toBe(antes.piezas - 1);
  });
});
describe('habitaciones', () => {
  test('la cocina abierta al salón cuenta en el presupuesto', () => {
    const p = piso(); expect(p.estancias.some((e) => e.tipo === 'cocina')).toBe(false); amueblar(p); p.alcance = ['cocina', 'fontaneria']; expect(cocinasDe(p)).toHaveLength(1);
    const claves = generarPartidas(p).map((x) => x.clave); for (const c of ['aca-cocina', 'aca-encimera', 'fon-cocina']) expect(claves).toContain(c);
  });
  test('detecta la dibujada dentro de otra y no las vecinas', () => {
    const p = piso(); expect(estanciasRepetidas(p.estancias)).toEqual([]); const d = p.estancias.find((e) => e.nombre === 'Dormitorio 2')!, c = d.puntos.reduce((a, q) => ({ x: a.x + q.x / d.puntos.length, y: a.y + q.y / d.puntos.length }), { x: 0, y: 0 });
    const dentro = [{ x: c.x - 0.5, y: c.y - 0.5 }, { x: c.x + 0.5, y: c.y - 0.5 }, { x: c.x + 0.5, y: c.y + 0.5 }, { x: c.x - 0.5, y: c.y + 0.5 }]; expect(estanciaSolapada(dentro, p.estancias)?.id).toBe(d.id);
    p.estancias.push({ ...d, id: 'x', nombre: 'Habitación 6', puntos: dentro }); expect(estanciasRepetidas(p.estancias).map((x) => x.e.id)).toEqual(['x']);
  });
});
