import { describe, expect, test } from 'vitest';
import { amueblar } from './diseno';
import { revisarElectricidad } from './electricidad';
import { revisarFontaneria } from './fontaneria';
import { proponerElectricidad, proponerFontaneria } from './instalaciones';
import { dentro, dist } from './geometria';
import { DATOS_NUEVO, proyectoEjemplo } from './plantillas';
import { piso } from './piso.prueba';

describe('propuesta de instalaciones', () => {
  for (const [nombre, crear] of [['piso irregular', piso], ['piso de ejemplo', () => proyectoEjemplo(DATOS_NUEVO)]] as const) for (const v of [0, 1, 2]) test(`${nombre}, variante ${v}: cumple las comprobaciones de la app`, () => {
    const p = crear(); amueblar(p, undefined, v); const n1 = proponerElectricidad(p), n2 = proponerFontaneria(p);
    const e = revisarElectricidad(p), f = revisarFontaneria(p), graves = [...e, ...f].filter((a) => a.nivel !== 'info').map((a) => a.texto);
    if (process.env.VER) console.log(nombre, v, p.electricos.length, p.tuberias.length, [...e, ...f].map((a) => `${a.nivel}: ${a.texto}`), n1, n2);
    expect([...e, ...f].filter((a) => a.nivel === 'error')).toEqual([]);
    expect(graves.filter((t) => !/la bajante/.test(t))).toEqual([]);
    expect(f.filter((a) => a.id.startsWith('con-'))).toEqual([]); expect(e.filter((a) => a.id.startsWith('min-') && !/Baño/.test(a.texto)).map((a) => a.texto)).toEqual([]);
    expect(p.electricos.filter((x) => x.tipo === 'cuadro')).toHaveLength(1);
  });
  test('cada dormitorio tiene interruptor junto a la puerta, no solo en la cama', () => {
    const p = piso(); amueblar(p); proponerElectricidad(p); const dorm = p.estancias.filter((e) => e.tipo === 'dormitorio'); expect(dorm.length).toBeGreaterThan(0);
    for (const e of dorm) { const cama = p.muebles.filter((m) => m.tipo.startsWith('cama')), s = p.electricos.filter((x) => ['interruptor', 'conmutador'].includes(x.tipo) && dentro(x, e.puntos)); expect(s.some((x) => x.altura > 1 && !cama.some((c) => dist(c, x) < 1.1)), e.nombre).toBe(true); }
  });
});
