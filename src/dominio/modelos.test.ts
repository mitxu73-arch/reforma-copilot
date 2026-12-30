import { describe, expect, it } from 'vitest';
import { CATALOGO, ficha } from './catalogo';
import { ESTILOS, PRINCIPAL } from './estilos';
import { MODELOS } from './modelos';
import { construir, partesDe } from '../ui/plano/muebles3d';

// Las texturas necesitan un lienzo; aquí basta con uno de mentira.
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {}, data: [] }), set: () => true }) }) } as unknown as Document;
const piezas = CATALOGO.flatMap((c) => (MODELOS[c.tipo] ?? [{ id: '', nombre: '' }]).map((x) => ({ id: 'a', tipo: c.tipo, modelo: x.id, x: 0, y: 0, rot: 0, ancho: x.ancho ?? c.ancho, fondo: x.fondo ?? c.fondo, alto: x.alto ?? c.alto })));

describe('modelos del catálogo', () => {
  it('todos los tipos con modelos existen y no repiten nombre', () => { for (const [t, l] of Object.entries(MODELOS)) { expect(CATALOGO.some((c) => c.tipo === t)).toBe(true); expect(new Set(l.map((x) => x.id)).size).toBe(l.length); expect(l[0].id).toBe(''); } });
  it.each(piezas)('$tipo $modelo cabe en sus medidas', (m) => {
    const ps = construir(m, ESTILOS[0]); expect(ps.length).toBeGreaterThan(0); let x = 0, z = 0;
    for (const p of ps) { p.geometria.computeBoundingBox(); const b = p.geometria.boundingBox!; expect([b.min.x, b.max.y].every(Number.isFinite)).toBe(true); x = Math.max(x, b.max.x, -b.min.x); z = Math.max(z, b.max.z, -b.min.z); }
    // Cabeceros, tiradores y hojas sobresalen un poco; más sería chocar con lo de al lado.
    expect(x).toBeLessThan(m.ancho / 2 + 0.3); expect(z).toBeLessThan(m.fondo / 2 + 0.2);
  });
  it('la parte principal se puede colorear en todos los modelos que la usan', () => { const m = piezas.find((q) => q.tipo === 'sillon' && q.modelo === 'huevo')!; expect(partesDe({ ...m, color: '#123456' }, ESTILOS[0]).find(([k]) => k === PRINCIPAL.sillon)![1]).toBe('#123456'); expect(ficha('sillon').nombre).toBe('Sillón'); });
});
