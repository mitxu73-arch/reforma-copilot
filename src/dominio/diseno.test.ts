import { describe, expect, test } from 'vitest';
import { amueblar, cabeEn, encajarMueble, interior, mejorSitio, meterDentro, moverMueble, mueblesFuera, revisarDiseno } from './diseno';
import { ficha } from './catalogo';
import { dentro, distPoligono, estanciaEn, proyectar, rectangulo } from './geometria';
import { DATOS_NUEVO, proyectoEjemplo } from './plantillas';
import { piso } from './piso.prueba';
import { esquemaProyecto, type Proyecto } from './tipos';

const de = (p: Proyecto, nombre: string) => p.muebles.filter((m) => estanciaEn(m, p.estancias)?.nombre === nombre).map((m) => m.tipo);

describe('nada se sale de la casa', () => {
  for (const [n, crea] of [['irregular', piso], ['de ejemplo', () => proyectoEjemplo(DATOS_NUEVO)]] as const) test(`arrastrar lejos en cualquier dirección (piso ${n})`, () => {
    const p = crea(); if (!p.muebles.some((m) => m.tipo === 'sofa')) amueblar(p);
    for (const m of p.muebles.filter((x) => ['cama-doble', 'comoda', 'mesa-centro', 'sofa', 'planta', 'silla', 'frigorifico'].includes(x.tipo))) for (let g = 0; g < 360; g += 15) for (const r of [6, 60]) {
      const q = { x: m.x + r * Math.cos((g * Math.PI) / 180), y: m.y + r * Math.sin((g * Math.PI) / 180) }; if (estanciaEn(q, p.estancias)) continue;
      const f = { ...m, ...encajarMueble(p, m, q) }, e = estanciaEn(f, p.estancias); expect(e, `${m.tipo} ${g} ${r}`).toBeTruthy(); expect(Math.max(...rectangulo(f).map((v) => (dentro(v, e!.puntos) ? 0 : distPoligono(v, e!.puntos)))), `${m.tipo} ${g} ${r} ${e!.nombre}`).toBeLessThan(0.35);
      expect(estanciaEn(moverMueble(p, m, q), p.estancias)).toBeTruthy();
    }
  });
  test('avisa de lo que ya estaba fuera y lo devuelve sin pisar nada', () => {
    const p = piso(); amueblar(p); const c = p.muebles.find((m) => m.tipo === 'cama-doble')!, t = p.muebles.find((m) => m.tipo === 'mesa-centro')!; c.x = 15; c.y = -51; t.x = -4; t.y = -3;
    expect(mueblesFuera(p).map((m) => m.tipo).sort()).toEqual(['cama-doble', 'mesa-centro']); expect(revisarDiseno(p).filter((a) => a.id.startsWith('fuera-'))).toHaveLength(2);
    expect(meterDentro(p)).toBe(2); expect(mueblesFuera(p)).toEqual([]); expect(estanciaEn(c, p.estancias)!.tipo).toBe('dormitorio'); expect(cabeEn(c, interior(estanciaEn(c, p.estancias)!, p).puntos)).toBe(true); expect(meterDentro(p)).toBe(0);
  });
  test('visto desde dentro, un mueble no salta a otra habitación a través de la pared', () => {
    const p = proyectoEjemplo(DATOS_NUEVO), m = p.muebles.find((x) => x.tipo === 'sofa')!; expect(estanciaEn({ ...encajarMueble(p, m, { x: 7, y: 2 }) }, p.estancias)!.nombre).toBe('Dormitorio principal');
    for (const q of [{ x: 7, y: 2 }, { x: 40, y: 2 }, { x: 8, y: 6 }]) expect(estanciaEn(encajarMueble(p, m, q, { sinCruzar: true }), p.estancias)!.nombre).toBe('Salón');
    expect(estanciaEn(encajarMueble(p, m, { x: 2, y: 5.8 }, { sinCruzar: true }), p.estancias)!.nombre).toBe('Cocina abierta');
  });
  test('lo de jardín puede ir fuera, pero cerca', () => {
    const p = proyectoEjemplo(DATOS_NUEVO), f = ficha('arbol'), a = { id: 'a', tipo: 'arbol', x: 12, y: 3, ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot: 0 }; p.muebles.push(a);
    expect(mueblesFuera(p)).toEqual([]); expect(encajarMueble(p, a, { x: 14, y: 3 })).toEqual({ x: 14, y: 3, rot: 0 }); expect(encajarMueble(p, a, { x: 90, y: 3 }).x).toBeLessThan(22);
  });
});

describe('diseño automático', () => {
  test('amuebla un piso irregular con lo esencial, sin tapar puertas ni pisarse', () => {
    const p = piso(); amueblar(p);
    expect(de(p, 'Baño')).toEqual(expect.arrayContaining(['ducha', 'inodoro', 'lavabo']));
    expect(de(p, 'Dormitorio 1')).toEqual(expect.arrayContaining(['cama-doble', 'mesita']));
    expect(de(p, 'Dormitorio 1')).not.toContain('armario');
    expect(de(p, 'Dormitorio 2')).toEqual(expect.arrayContaining(['cama-doble', 'armario']));
    expect(de(p, 'Armario')).toContain('armario');
    expect(de(p, 'Salón y cocina')).toEqual(expect.arrayContaining(['sofa', 'tv', 'mesa-centro', 'silla', 'fregadero', 'cocina', 'frigorifico', 'lavadora']));
    expect(revisarDiseno(p)).toEqual([]);
    for (const m of p.muebles) if (!['bajante', 'cortina', 'cuadro', 'espejo'].includes(m.tipo)) expect(cabeEn(m, estanciaEn(m, p.estancias)!.puntos), m.tipo).toBe(true);
    expect(esquemaProyecto.safeParse(p).success).toBe(true);
  });
  test('si la habitación está dibujada por el eje de la pared, nada se mete en el muro', () => {
    const p = proyectoEjemplo(DATOS_NUEVO); p.muebles = []; amueblar(p); const enMuro = p.muebles.filter((m) => !['bajante', 'llave'].includes(m.tipo) && rectangulo({ ...m, ancho: m.ancho * 0.9, fondo: m.fondo * 0.9 }).some((q) => p.paredes.some((w) => { const r = proyectar(q, w.a, w.b); return r.t > 0.01 && r.t < 0.99 && r.d < w.grosor / 2 - 0.02; })));
    expect(p.muebles.length).toBeGreaterThan(20); expect(enMuro.map((m) => m.tipo)).toEqual([]);
  });
  test('las variantes también son válidas y cambian la distribución', () => {
    const base = piso(); amueblar(base); const firma = (q: Proyecto) => q.muebles.map((m) => `${m.tipo}${m.x.toFixed(1)}${m.y.toFixed(1)}`).sort().join();
    const firmas = new Set([firma(base)]);
    for (const v of [1, 2, 3, 4]) { const p = piso(); amueblar(p, undefined, v); firmas.add(firma(p)); expect(revisarDiseno(p), `variante ${v}`).toEqual([]); expect(de(p, 'Dormitorio 2')).toContain('cama-doble'); expect(de(p, 'Salón y cocina')).toContain('sofa'); }
    expect(firmas.size).toBeGreaterThan(2);
  });
  test('rehacer una habitación no toca las demás ni la bajante', () => {
    const p = piso(); amueblar(p); const antes = p.muebles.filter((m) => estanciaEn(m, p.estancias)?.nombre !== 'Dormitorio 2').map((m) => m.id).sort();
    amueblar(p, p.estancias[4].id, 2);
    expect(p.muebles.filter((m) => estanciaEn(m, p.estancias)?.nombre !== 'Dormitorio 2').map((m) => m.id).sort()).toEqual(antes); expect(p.muebles.filter((m) => m.tipo === 'bajante')).toHaveLength(1);
  });
  test('el piso de ejemplo también se amuebla', () => { const p = proyectoEjemplo(DATOS_NUEVO); amueblar(p); expect(revisarDiseno(p)).toEqual([]); expect(de(p, 'Cocina abierta')).toEqual(expect.arrayContaining(['fregadero', 'cocina'])); });
  test('mejorSitio busca hueco y encajarMueble pega a la pared', () => {
    const p = piso(); amueblar(p); const e = p.estancias[3], m = mejorSitio(p, 'planta', e)!; expect(m).toBeTruthy(); expect(cabeEn(m, e.puntos)).toBe(true);
    const f = ficha('comoda'), r = encajarMueble(p, { id: 'x', tipo: 'comoda', x: 0, y: 0, ancho: f.ancho, fondo: f.fondo, alto: f.alto, rot: 45 }, { x: 2.7, y: 4.4 }); expect(Math.abs(r.rot)).toBeCloseTo(90, 0); expect(r.x).toBeCloseTo(2.4 + f.fondo / 2 + 0.01, 1);
  });
});
