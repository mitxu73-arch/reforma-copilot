import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { orientar } from '../ui/plano/movimiento';
import { ficha } from './catalogo';
import { area, dentro, dist, rectangulo } from './geometria';
import { hayPaso, paradas } from './paseo';
import { escenaEnPaso, ULTIMO_PASO } from './simulacion';
import type { Proyecto } from './tipos';

const j = JSON.parse(readFileSync('ejemplos/piso-ejemplo.json', 'utf8')), p = (j.proyecto ?? j) as Proyecto, e = escenaEnPaso(p, ULTIMO_PASO), l = paradas(p, e);
describe('paseo con gafas', () => {
  it('se puede ir a todas las habitaciones y nunca se pisa un mueble', () => {
    for (const s of p.estancias.filter((x) => area(x.puntos) > 1.5)) expect(l.some((q) => q.sala === s.id), s.nombre).toBe(true);
    const solidos = p.muebles.filter((m) => !ficha(m.tipo).libre && !ficha(m.tipo).z).map(rectangulo); for (const q of l) expect(solidos.some((r) => dentro(q, r))).toBe(false);
    for (const a of l) for (const b of l) if (a !== b && a.sala === b.sala) expect(dist(a, b)).toBeGreaterThan(0.85);
  });
  it('no se atraviesan las paredes, pero sí las puertas', () => {
    const w = { id: 'w', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, grosor: 0.1 } as Proyecto['paredes'][number], h = { id: 'h', paredId: 'w', tipo: 'puerta', pos: 0.5, ancho: 0.8 } as Proyecto['huecos'][number];
    expect(hayPaso({ x: 1, y: -1 }, { x: 1, y: 1 }, { paredes: [w], huecos: [h] })).toBe(false); expect(hayPaso({ x: 2, y: -1 }, { x: 2, y: 1 }, { paredes: [w], huecos: [h] })).toBe(true); expect(hayPaso({ x: 2, y: -1 }, { x: 2, y: 1 }, { paredes: [w], huecos: [{ ...h, tipo: 'ventana' }] })).toBe(false);
  });
});
describe('orientación del móvil', () => {
  const mira = (a: number, b: number, g: number, s: number) => { const q = orientar(new THREE.Quaternion(), a, b, g, s); return { d: new THREE.Vector3(0, 0, -1).applyQuaternion(q), arriba: new THREE.Vector3(0, 1, 0).applyQuaternion(q), der: new THREE.Vector3(1, 0, 0).applyQuaternion(q) }; };
  it('de pie y en vertical mira al frente', () => { const { d, arriba } = mira(0, 90, 0, 0); expect(d.z).toBeCloseTo(-1); expect(arriba.y).toBeCloseTo(1); });
  it('plano sobre la mesa mira al suelo', () => { expect(mira(0, 0, 0, 0).d.y).toBeCloseTo(-1); });
  it('tumbado mira al frente, con la pantalla girada o sin girar', () => { const a = mira(0, 0, -90, 90); expect(Math.abs(a.d.y)).toBeLessThan(1e-6); expect(a.arriba.y).toBeCloseTo(1); const b = mira(0, 0, -90, 0); expect(Math.abs(b.d.y)).toBeLessThan(1e-6); expect(Math.abs(b.der.y)).toBeCloseTo(1); });
});
