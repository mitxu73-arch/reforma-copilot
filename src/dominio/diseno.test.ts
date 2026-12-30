import { describe, expect, test } from 'vitest';
import { amueblar, cabeEn, encajarMueble, mejorSitio, revisarDiseno } from './diseno';
import { ficha } from './catalogo';
import { estanciaEn, proyectar, rectangulo } from './geometria';
import { DATOS_NUEVO, proyectoEjemplo } from './plantillas';
import { piso } from './piso.prueba';
import { esquemaProyecto, type Proyecto } from './tipos';

const de = (p: Proyecto, nombre: string) => p.muebles.filter((m) => estanciaEn(m, p.estancias)?.nombre === nombre).map((m) => m.tipo);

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
