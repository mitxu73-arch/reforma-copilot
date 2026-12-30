/** Geometría plana en metros. Sin dependencias, para poder probarla y reutilizarla. */
import type { Estancia, Hueco, Pared, Proyecto, Punto } from './tipos';

export const dist = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);
export const redondear = (n: number, dec = 2) => Math.round((n + Number.EPSILON) * 10 ** dec) / 10 ** dec;
export const longitud = (pts: Punto[]) => pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0);

export function area(pts: Punto[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

export function centroide(pts: Punto[]): Punto {
  let s = 0, x = 0, y = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], c = a.x * b.y - b.x * a.y;
    s += c; x += (a.x + b.x) * c; y += (a.y + b.y) * c;
  }
  if (Math.abs(s) < 1e-9) return { x: media(pts.map((p) => p.x)), y: media(pts.map((p) => p.y)) };
  return { x: x / (3 * s), y: y / (3 * s) };
}
const media = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

export function dentro(p: Punto, pol: Punto[]): boolean {
  let r = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}

/** Proyección de p sobre el segmento ab: posición t (0..1), punto y distancia. */
export function proyectar(p: Punto, a: Punto, b: Punto) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  const punto = { x: a.x + t * dx, y: a.y + t * dy };
  return { t, punto, d: dist(p, punto) };
}

export function interseccion(a: Punto, b: Punto, c: Punto, d: Punto): Punto | null {
  const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den, u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * r.x, y: a.y + t * r.y } : null;
}

/** Distancia mínima entre dos segmentos. */
export function distSegmentos(a: Punto, b: Punto, c: Punto, d: Punto): number {
  if (interseccion(a, b, c, d)) return 0;
  return Math.min(proyectar(a, c, d).d, proyectar(b, c, d).d, proyectar(c, a, b).d, proyectar(d, a, b).d);
}

export function distPoligono(p: Punto, pol: Punto[]): number {
  if (dentro(p, pol)) return 0;
  return Math.min(...pol.map((a, i) => proyectar(p, a, pol[(i + 1) % pol.length]).d));
}

/** Esquinas de un rectángulo centrado en (x,y) y girado `rot` grados. */
export function rectangulo(m: { x: number; y: number; ancho: number; fondo: number; rot: number }): Punto[] {
  const r = (m.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), w = m.ancho / 2, h = m.fondo / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => ({ x: m.x + x * c - y * s, y: m.y + x * s + y * c }));
}

/** ¿Hay una pared (que no se vaya a demoler) entre dos puntos? */
export const hayParedEntre = (a: Punto, b: Punto, paredes: Pared[]) =>
  paredes.some((w) => w.estado !== 'demoler' && interseccion(a, b, w.a, w.b));

export const estanciaEn = (p: Punto, estancias: Estancia[]) =>
  estancias.filter((e) => dentro(p, e.puntos)).sort((a, b) => area(a.puntos) - area(b.puntos))[0];

interface Contacto { pared: Pared; largo: number; t0: number; t1: number }

/** Tramos de pared que coinciden con el contorno de la estancia. */
export function contactos(e: Estancia, paredes: Pared[]): Contacto[] {
  const res: Contacto[] = [];
  e.puntos.forEach((a, i) => {
    const b = e.puntos[(i + 1) % e.puntos.length];
    for (const w of paredes) {
      const L = dist(w.a, w.b);
      if (w.estado === 'demoler' || L < 0.01) continue;
      const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L };
      const sep = (p: Punto) => Math.abs((p.x - w.a.x) * u.y - (p.y - w.a.y) * u.x);
      const tol = w.grosor / 2 + 0.05;
      if (sep(a) > tol || sep(b) > tol) continue;
      const ta = (a.x - w.a.x) * u.x + (a.y - w.a.y) * u.y, tb = (b.x - w.a.x) * u.x + (b.y - w.a.y) * u.y;
      const t0 = Math.max(0, Math.min(ta, tb)), t1 = Math.min(L, Math.max(ta, tb));
      if (t1 - t0 > 0.05) res.push({ pared: w, largo: t1 - t0, t0, t1 });
    }
  });
  return res;
}

export interface Medicion { id: string; nombre: string; tipo: Estancia['tipo']; suelo: number; perimetro: number; pared: number }

/**
 * Superficie útil y de paredes de una estancia. Si el contorno se trazó por el eje
 * de los muros, se descuenta medio grosor. Es una aproximación (no resta esquinas).
 */
export function medirEstancia(e: Estancia, p: Pick<Proyecto, 'paredes' | 'huecos'>): Medicion {
  let descuento = 0, perimetro = 0, pared = 0;
  for (const c of contactos(e, p.paredes)) {
    const medio = { x: (c.pared.a.x + c.pared.b.x) / 2, y: (c.pared.a.y + c.pared.b.y) / 2 };
    // Solo se descuenta si el contorno va por el eje y no por la cara interior.
    const separacion = Math.min(...e.puntos.map((q, i) => lineaDist(medio, q, e.puntos[(i + 1) % e.puntos.length])));
    descuento += c.largo * Math.max(0, c.pared.grosor / 2 - separacion);
    perimetro += c.largo;
    pared += c.largo * c.pared.altura;
    const L = dist(c.pared.a, c.pared.b);
    for (const h of p.huecos)
      if (h.paredId === c.pared.id && h.pos * L >= c.t0 && h.pos * L <= c.t1) pared -= h.ancho * h.alto;
  }
  return {
    id: e.id, nombre: e.nombre, tipo: e.tipo, suelo: redondear(Math.max(0, area(e.puntos) - descuento)),
    perimetro: redondear(perimetro), pared: redondear(Math.max(0, pared)),
  };
}
const lineaDist = (p: Punto, a: Punto, b: Punto) => {
  const L = dist(a, b);
  return L < 1e-6 ? Infinity : Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / L;
};

export const mediciones = (p: Proyecto) => p.estancias.map((e) => medirEstancia(e, p));

/** Cocinas: también la que está abierta al salón. */
export const cocinasDe = (p: Pick<Proyecto, 'estancias' | 'muebles'>) => p.estancias.filter((e) => e.tipo === 'cocina' || p.muebles.some((m) => m.tipo === 'fregadero' && dentro(m, e.puntos)));

/** Habitación que ya ocupa ese sitio: comparten más de la mitad de la más pequeña. */
export function estanciaSolapada(puntos: Punto[], estancias: Estancia[]): Estancia | undefined {
  const parte = (a: Punto[], b: Punto[]) => { const xs = a.map((q) => q.x), ys = a.map((q) => q.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = (Math.max(...xs) - x0) / 12, h = (Math.max(...ys) - y0) / 12; let n = 0, d = 0; for (let i = 0.5; i < 12; i++) for (let j = 0.5; j < 12; j++) { const q = { x: x0 + i * w, y: y0 + j * h }; if (dentro(q, a)) { n++; if (dentro(q, b)) d++; } } return n ? d / n : 0; };
  return estancias.find((e) => { const mia = area(puntos), suya = area(e.puntos); return mia <= suya ? parte(puntos, e.puntos) > 0.5 : parte(e.puntos, puntos) > 0.5; });
}
/** Habitaciones dibujadas dentro de otra, casi siempre sin querer. */
export const estanciasRepetidas = (es: Estancia[]) => es.flatMap((e) => { const en = estanciaSolapada(e.puntos, es.filter((x) => x.id !== e.id && area(x.puntos) > area(e.puntos))); return en ? [{ e, en }] : []; });

export function limites(p: Proyecto): { x0: number; y0: number; x1: number; y1: number } | null {
  const pts = [
    ...p.paredes.flatMap((w) => [w.a, w.b]), ...p.estancias.flatMap((e) => e.puntos),
    ...p.tuberias.flatMap((t) => t.puntos), ...p.muebles, ...p.electricos,
  ];
  if (p.fondo) pts.push({ x: p.fondo.x, y: p.fondo.y }, { x: p.fondo.x + p.fondo.anchoPx * p.fondo.metrosPorPx, y: p.fondo.y + p.fondo.altoPx * p.fondo.metrosPorPx });
  if (!pts.length) return null;
  const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** Ajusta un punto a extremos de pared, ejes de pared, ángulo recto y rejilla, en ese orden. */
export function ajustar(p: Punto, paredes: Pared[], opciones: { rejilla: number; tolerancia: number; desde?: Punto }): Punto {
  const { rejilla, tolerancia, desde } = opciones;
  const extremos = paredes.flatMap((w) => [w.a, w.b]).map((q) => ({ q, d: dist(p, q) })).sort((a, b) => a.d - b.d)[0];
  if (extremos && extremos.d < tolerancia) return { ...extremos.q };
  let q = { ...p };
  let recto: 'x' | 'y' | null = null;
  if (desde) {
    if (Math.abs(p.y - desde.y) < tolerancia * 1.2) { q.y = desde.y; recto = 'y'; }
    else if (Math.abs(p.x - desde.x) < tolerancia * 1.2) { q.x = desde.x; recto = 'x'; }
  }
  const eje = paredes.map((w) => proyectar(q, w.a, w.b)).sort((a, b) => a.d - b.d)[0];
  if (eje && eje.d < tolerancia) {
    if (recto === 'y') return { x: redondear(eje.punto.x, 3), y: q.y };
    if (recto === 'x') return { x: q.x, y: redondear(eje.punto.y, 3) };
    return { x: redondear(eje.punto.x, 3), y: redondear(eje.punto.y, 3) };
  }
  const g = (n: number) => redondear(Math.round(n / rejilla) * rejilla, 3);
  q = { x: recto === 'x' ? q.x : g(q.x), y: recto === 'y' ? q.y : g(q.y) };
  return q;
}

/** Trozos macizos de una pared una vez descontados los huecos, para dibujarla en 3D. */
export function trocearPared(w: Pared, huecos: Hueco[], cortes: number[] = []) {
  const L = dist(w.a, w.b);
  const hs = huecos.filter((h) => h.paredId === w.id).map((h) => ({
    h, i: Math.max(0, h.pos * L - h.ancho / 2), f: Math.min(L, h.pos * L + h.ancho / 2),
  }));
  const xs = [...new Set([0, L, ...cortes.filter((c) => c > 0.01 && c < L - 0.01), ...hs.flatMap((h) => [h.i, h.f])])].sort((a, b) => a - b);
  const res: { i: number; f: number; z0: number; z1: number }[] = [];
  for (let k = 0; k < xs.length - 1; k++) {
    const i = xs[k], f = xs[k + 1], m = (i + f) / 2;
    if (f - i < 1e-4) continue;
    let z = 0;
    for (const { h } of hs.filter((o) => m > o.i && m < o.f).sort((a, b) => a.h.antepecho - b.h.antepecho)) {
      if (h.antepecho > z) res.push({ i, f, z0: z, z1: Math.min(w.altura, h.antepecho) });
      z = Math.max(z, h.antepecho + h.alto);
    }
    if (z < w.altura) res.push({ i, f, z0: z, z1: w.altura });
  }
  return res;
}

/** Hacia dónde abre una puerta: 1 = izquierda de a→b (y negativa si va hacia +x), −1 = derecha. Nunca hacia el exterior. */
export function ladoPuerta(w: Pared, h: Hueco, estancias: Estancia[]): 1 | -1 {
  const L = dist(w.a, w.b) || 1, n = { x: (w.b.y - w.a.y) / L, y: -(w.b.x - w.a.x) / L }, d = w.grosor / 2 + 0.3;
  const q = { x: w.a.x + (w.b.x - w.a.x) * h.pos, y: w.a.y + (w.b.y - w.a.y) * h.pos };
  return !estanciaEn({ x: q.x + n.x * d, y: q.y + n.y * d }, estancias) && estanciaEn({ x: q.x - n.x * d, y: q.y - n.y * d }, estancias) ? -1 : 1;
}
