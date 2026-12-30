/** Elige desde dónde mirar una habitación para que se vea lo máximo posible. */
import { ficha } from './catalogo';
import { centroide, dentro, dist, distPoligono, estanciaEn, proyectar, rectangulo } from './geometria';
import type { Estancia, Proyecto, Punto } from './tipos';

export interface Mirada { q: Punto; /** Giro horizontal de la cámara, en radianes. */ giro: number }
export function mejorMirada(p: Proyecto, e: Estancia, campo = 0.55): Mirada {
  const ms = p.muebles.filter((m) => estanciaEn(m, p.estancias)?.id === e.id && m.tipo !== 'bajante' && m.tipo !== 'llave'), c = centroide(e.puntos), solidos = ms.filter((m) => !ficha(m.tipo).libre && !ficha(m.tipo).z);
  const altos = solidos.filter((m) => m.alto > 1.25).map(rectangulo), todos = solidos.map((m) => ({ r: rectangulo(m), bajo: m.alto < 0.8 }));
  const xs = e.puntos.map((q) => q.x), ys = e.puntos.map((q) => q.y), x0 = Math.min(...xs), y0 = Math.min(...ys), dx = (Math.max(...xs) - x0) / 14, dy = (Math.max(...ys) - y0) / 14;
  const puntos = [...ms.filter((m) => m.tipo !== 'cuadro' && m.tipo !== 'cortina').map((m) => ({ x: m.x, y: m.y, peso: 0.6 + m.ancho * m.fondo * (0.5 + m.alto) })), { ...c, peso: 1 }];
  let mejor: Mirada = { q: c, giro: 0 }, v0 = -Infinity;
  for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) {
    const q = { x: x0 + i * dx, y: y0 + j * dy }; if (!dentro(q, e.puntos)) continue;
    const muro = Math.min(...e.puntos.map((a, k) => proyectar(q, a, e.puntos[(k + 1) % e.puntos.length]).d)); if (muro < 0.14 || altos.some((r) => distPoligono(q, r) < 0.35)) continue;
    const encima = todos.some((s) => distPoligono(q, s.r) < (s.bajo ? 0.02 : 0.2));
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8, u = { x: -Math.sin(a), y: -Math.cos(a) }; let v = encima ? -1.5 : 0;
      for (const o of puntos) { const d = dist(o, q); if (d < 0.5) { v -= o.peso * 0.4; continue; } const cos = ((o.x - q.x) * u.x + (o.y - q.y) * u.y) / d, g = Math.acos(Math.min(1, Math.max(-1, cos))); if (g < campo) v += o.peso * (1 - 0.4 * (g / campo)) * Math.min(1, d / 1.8); }
      if (altos.some((r) => [0.4, 0.8].some((d) => distPoligono({ x: q.x + u.x * d, y: q.y + u.y * d }, r) < 0.12))) v -= 3;
      if (v > v0) { v0 = v; mejor = { q, giro: a }; }
    }
  }
  return mejor;
}
