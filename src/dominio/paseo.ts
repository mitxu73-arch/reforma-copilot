/** Sitios del suelo a los que se puede ir con las gafas puestas. */
import { ficha } from './catalogo';
import { area, dentro, dist, distPoligono, estanciaEn, proyectar, rectangulo } from './geometria';
import type { Hueco, Pared, Proyecto, Punto } from './tipos';

export interface Parada extends Punto { sala: string }
type Obra = { paredes: Pared[]; huecos: Hueco[]; /** Si los muebles están puestos. */ muebles: boolean };
/** Lo que ocupa una persona de pie, con algo de margen. */
const CUERPO = 0.24, PASO = 1.1;

const cruce = (a: Punto, b: Punto, w: Pared): { u: number; v: number } | null => {
  const rx = b.x - a.x, ry = b.y - a.y, sx = w.b.x - w.a.x, sy = w.b.y - w.a.y, den = rx * sy - ry * sx; if (Math.abs(den) < 1e-9) return null;
  const u = ((w.a.x - a.x) * sy - (w.a.y - a.y) * sx) / den, v = ((w.a.x - a.x) * ry - (w.a.y - a.y) * rx) / den; return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? { u, v } : null;
};
/** Si se puede ir en línea recta de un sitio a otro sin atravesar una pared, pasando por las puertas. */
export function hayPaso(a: Punto, b: Punto, e: Pick<Obra, 'paredes' | 'huecos'>): boolean {
  return e.paredes.every((w) => { const c = cruce(a, b, w); if (!c) return true; const L = dist(w.a, w.b); return e.huecos.some((h) => h.paredId === w.id && h.tipo === 'puerta' && Math.abs(h.pos - c.v) * L < h.ancho / 2 - 0.05); });
}

/** Reparte paradas por el suelo libre de cada habitación. Todas las habitaciones en las que cabe una persona tienen al menos una. */
export function paradas(p: Proyecto, e: Obra): Parada[] {
  const solidos = e.muebles ? p.muebles.filter((m) => !ficha(m.tipo).libre && !ficha(m.tipo).z && !(m.z && m.z > 1)).map(rectangulo) : [], r: Parada[] = [];
  const cabe = (q: Punto, margen: number) => solidos.every((s) => distPoligono(q, s) >= margen) && e.paredes.every((w) => proyectar(q, w.a, w.b).d >= w.grosor / 2 + margen);
  for (const s of p.estancias) {
    if (area(s.puntos) < 0.8) continue; const xs = s.puntos.map((q) => q.x), ys = s.puntos.map((q) => q.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), libres: { q: Punto; aire: number }[] = [];
    for (let x = x0 + 0.1; x < x1; x += 0.15) for (let y = y0 + 0.1; y < y1; y += 0.15) {
      const q = { x, y }; if (!dentro(q, s.puntos) || estanciaEn(q, p.estancias)?.id !== s.id || !cabe(q, CUERPO)) continue;
      libres.push({ q, aire: Math.min(0.8, ...solidos.map((m) => distPoligono(q, m)), ...e.paredes.map((w) => proyectar(q, w.a, w.b).d - w.grosor / 2)) });
    }
    // Primero los sitios más despejados; después, los que quedan lejos de los ya elegidos.
    libres.sort((a, b) => b.aire - a.aire); const mias: Parada[] = []; for (const { q } of libres) if (mias.every((m) => dist(m, q) >= PASO) && mias.length < 14) mias.push({ ...q, sala: s.id }); r.push(...mias);
  }
  return r;
}
