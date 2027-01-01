/** Lo que hay en cada pared, vista de frente desde dentro de la habitación: medidas para marcar y zonas donde no taladrar. */
import { COLOR_RED, ELECTRICOS, NOMBRE_RED } from './catalogo';
import { tramos } from './diseno';
import { esquemaDe } from './esquema';
import { dist, estanciaEn, proyectar } from './geometria';
import { DATOS_CIRCUITO } from './normativa';
import { CIRCUITOS, type Electrico, type Estancia, type Proyecto, type Punto } from './tipos';

/** Distancia a cada lado de un cable o tubo en la que la app avisa. Es un criterio propio, no una norma. */
export const MARGEN = 0.15;
/** En la pared se mide desde la esquina izquierda (x) y desde el suelo (y), en metros. */
export interface Linea { clase: 'cable' | 'tubo'; a: Punto; b: Punto; color: string; nombre: string }
export interface Marca { id: string; e: Electrico; x: number; y: number; nombre: string; color: string; /** Está en la habitación de detrás. */ detras: boolean }
export interface Hueco2 { tipo: 'puerta' | 'ventana'; x0: number; x1: number; y0: number; y1: number }
export interface CaraPared { id: string; sala: Estancia; nombre: string; /** Extremos en el plano, de izquierda a derecha. */ a: Punto; b: Punto; L: number; H: number; huecos: Hueco2[]; marcas: Marca[]; lineas: Linea[] }

/** Lados del contorno, juntando los que siguen en línea recta. */
function lados(e: Estancia): [Punto, Punto][] {
  const ps = e.puntos, giro = (i: number) => { const a = ps[(i - 1 + ps.length) % ps.length], b = ps[i], c = ps[(i + 1) % ps.length], g = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x); return Math.abs(Math.atan2(Math.sin(g), Math.cos(g))); };
  const esquinas = ps.flatMap((_, i) => (giro(i) > 0.09 ? [i] : [])); if (esquinas.length < 3) return ps.map((a, i) => [a, ps[(i + 1) % ps.length]]);
  return esquinas.map((i, k) => [ps[i], ps[esquinas[(k + 1) % esquinas.length]]]);
}

/** Un cable no cruza una puerta ni una ventana: si hay una encima, sube por el lado más cercano. */
function subida(x: number, y: number, huecos: Hueco2[], L: number): number {
  const tapa = (q: number) => huecos.find((h) => q > h.x0 - 0.02 && q < h.x1 + 0.02 && h.y1 > y), h = tapa(x); if (!h) return x;
  for (const k of [0.15, 0.05]) { const lados = [h.x0 - k, h.x1 + k].filter((q) => q > 0.03 && q < L - 0.03 && !tapa(q)).sort((m, n) => Math.abs(m - x) - Math.abs(n - x)); if (lados.length) return lados[0]; }
  return x;
}
export function carasDe(p: Proyecto, sala: Estancia): CaraPared[] {
  const paredes = p.paredes.filter((w) => w.estado !== 'demoler'), H = p.vivienda.alturaTecho, red = esquemaDe(p, 'E'), r: CaraPared[] = [];
  for (const [p0, p1] of lados(sala)) {
    const L = dist(p0, p1); if (L < 0.3) continue;
    const [t] = tramos({ ...sala, puntos: sala.puntos }, p).filter((s) => proyectar({ x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }, p0, p1).d < 0.1 && Math.abs((s.u.x * (p1.x - p0.x) + s.u.y * (p1.y - p0.y)) / L) > 0.98).sort((a, b) => b.L - a.L); if (!t) continue;
    // Mirando a la pared desde dentro, la derecha queda a 90 grados de la mirada (el plano tiene la y hacia abajo).
    const der = { x: t.n.y, y: -t.n.x }, a = (p1.x - p0.x) * der.x + (p1.y - p0.y) * der.y > 0 ? p0 : p1, b = a === p0 ? p1 : p0, u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    const X = (q: Punto) => (q.x - a.x) * u.x + (q.y - a.y) * u.y, fuera = (q: Punto) => -((q.x - a.x) * t.n.x + (q.y - a.y) * t.n.y);
    // Las paredes que forman esta cara: a ellas se pegan los mecanismos de los dos lados.
    const mias = paredes.filter((w) => { const l = dist(w.a, w.b) || 1; return Math.abs(((w.b.x - w.a.x) * u.x + (w.b.y - w.a.y) * u.y) / l) > 0.97 && [w.a, w.b].some((q) => Math.abs(fuera(q)) < w.grosor / 2 + 0.2) && Math.max(X(w.a), X(w.b)) > 0.05 && Math.min(X(w.a), X(w.b)) < L - 0.05; }); if (!mias.length) continue;
    const grueso = Math.max(...mias.map((w) => w.grosor)), enPared = (q: Punto) => { const x = X(q), f = fuera(q); return x > -0.02 && x < L + 0.02 && f > -0.22 && f < grueso + 0.22; }, lim = (x: number) => Math.max(0, Math.min(L, x));
    const huecos = p.huecos.flatMap((h): Hueco2[] => { const w = mias.find((x) => x.id === h.paredId); if (!w) return []; const c = X({ x: w.a.x + (w.b.x - w.a.x) * h.pos, y: w.a.y + (w.b.y - w.a.y) * h.pos }), x0 = lim(c - h.ancho / 2), x1 = lim(c + h.ancho / 2); return x1 - x0 < 0.1 ? [] : [{ tipo: h.tipo, x0, x1, y0: h.antepecho, y1: Math.min(H, h.antepecho + h.alto) }]; });
    const marcas = p.electricos.filter((e) => e.tipo !== 'luz' && enPared(e)).flatMap((e): Marca[] => {
      const w = mias.map((x) => ({ x, d: proyectar(e, x.a, x.b).d })).sort((m, n) => m.d - n.d)[0], otra = paredes.some((x) => !mias.includes(x) && proyectar(e, x.a, x.b).d < w.d - 0.02); if (otra) return [];
      return [{ id: e.id, e, x: lim(X(e)), y: e.altura, nombre: ELECTRICOS[e.tipo].nombre, color: e.circuito ? DATOS_CIRCUITO[e.circuito].color : '#4b5d64', detras: fuera(e) > grueso / 2 || (estanciaEn(e, p.estancias) ?? sala).id !== sala.id && fuera(e) > 0 }];
    });
    const lineas: Linea[] = [];
    // Cada punto recibe su cable desde el techo. También bajan los de los interruptores y los de las cajas, aunque no estén dibujadas.
    for (const c of CIRCUITOS) {
      const suyos = red.tramos.filter((t) => t.conductos?.some((k) => k.circuito === c)), baja = (x0: number, y0: number) => {
        const x = subida(x0, y0, huecos, L), de = { clase: 'cable' as const, color: DATOS_CIRCUITO[c].color, nombre: `Cable: ${DATOS_CIRCUITO[c].nombre.toLowerCase()}` };
        if (x !== x0) lineas.push({ ...de, a: { x: x0, y: y0 }, b: { x, y: y0 } }); lineas.push({ ...de, a: { x, y: y0 }, b: { x, y: H } });
      };
      for (const id of new Set(suyos.flatMap((t) => [t.a, t.b]))) { const m = marcas.find((q) => q.id === id), q = red.piezas.find((z) => z.id === id)!; if (m) baja(m.x, m.y); else if (q.supuesta && enPared(q.pos)) baja(lim(X(q.pos)), q.pos.z); }
    }
    for (const tb of p.tuberias) {
      const pon = (q: Punto, z: Punto, y0: number, y1: number) => { if (Math.max(y0, y1) < 0) return; lineas.push({ clase: 'tubo', a: { x: lim(X(q)), y: Math.max(0, y0) }, b: { x: lim(X(z)), y: Math.min(H, y1) }, color: COLOR_RED[tb.red], nombre: NOMBRE_RED[tb.red] }); };
      tb.puntos.slice(1).forEach((z, i) => { const q = tb.puntos[i]; if (Math.abs(X(z) - X(q)) > 0.1 && Math.abs(fuera(q)) < grueso + 0.22 && Math.abs(fuera(z)) < grueso + 0.22 && fuera(q) > -0.22 && fuera(z) > -0.22 && Math.max(X(q), X(z)) > 0 && Math.min(X(q), X(z)) < L) pon(q, z, tb.altura, tb.altura); });
      // Igual que en 3D: si va por el techo, baja en los extremos hasta el aparato.
      if (tb.altura > 1.5) for (const q of [tb.puntos[0], tb.puntos[tb.puntos.length - 1]]) if (enPared(q)) pon(q, q, 0.55, tb.altura);
    }
    const vistos = new Set<string>(), unicas = lineas.filter((l) => { const k = [l.nombre, l.a.x, l.a.y, l.b.x, l.b.y].map((v) => (typeof v === 'number' ? v.toFixed(2) : v)).join(); if (vistos.has(k)) return false; vistos.add(k); return true; });
    r.push({ id: `${sala.id}-${r.length}`, sala, nombre: `Pared ${r.length + 1}`, a, b, L, H, huecos, marcas: marcas.sort((m, n) => m.x - n.x), lineas: unicas });
  }
  return r;
}

export interface Veredicto { nivel: 'no' | 'cerca' | 'nada'; texto: string; d: number | null }
/** ¿Qué dice el plano de ese punto? Nunca da permiso: solo sabe lo que está dibujado. */
export function mirarPunto(c: CaraPared, q: Punto): Veredicto {
  if (c.huecos.some((h) => q.x > h.x0 && q.x < h.x1 && q.y > h.y0 && q.y < h.y1)) return { nivel: 'nada', texto: 'Ahí hay una puerta o una ventana.', d: null };
  const cosas = [...c.lineas.map((l) => ({ d: proyectar(q, l.a, l.b).d, n: l.nombre })), ...c.marcas.map((m) => ({ d: dist(q, m), n: m.nombre }))].sort((a, b) => a.d - b.d), x = cosas[0];
  if (!x) return { nivel: 'nada', texto: 'En el plano no hay nada en esta pared.', d: null };
  const cm = Math.round(x.d * 100);
  if (x.d < 0.05) return { nivel: 'no', texto: `No taladres: por ahí pasa ${x.n}.`, d: x.d };
  if (x.d < MARGEN) return { nivel: 'cerca', texto: `Demasiado cerca: ${x.n} a ${cm} cm.`, d: x.d };
  return { nivel: 'nada', texto: `El plano no marca nada a menos de ${cm} cm.`, d: x.d };
}

/** Lleva el rectángulo de la pared a cuatro puntos de una foto. Orden: arriba izquierda, arriba derecha, abajo derecha, abajo izquierda. */
export function perspectiva(x0: number, x1: number, H: number, q: Punto[]): { ida: (p: Punto) => Punto; vuelta: (p: Punto) => Punto } | null {
  const [A, B, C, D] = q, dx1 = B.x - C.x, dx2 = D.x - C.x, dx3 = A.x - B.x + C.x - D.x, dy1 = B.y - C.y, dy2 = D.y - C.y, dy3 = A.y - B.y + C.y - D.y, det = dx1 * dy2 - dx2 * dy1; if (Math.abs(det) < 1e-9) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det, a = B.x - A.x + g * B.x, b = D.x - A.x + h * D.x, d = B.y - A.y + g * B.y, e = D.y - A.y + h * D.y, W = x1 - x0;
  const m = [a, b, A.x, d, e, A.y, g, h, 1], c = [m[4] - m[5] * m[7], m[2] * m[7] - m[1], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3], m[0] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]];
  const por = (n: number[], u: number, v: number) => { const k = n[6] * u + n[7] * v + n[8]; return { x: (n[0] * u + n[1] * v + n[2]) / k, y: (n[3] * u + n[4] * v + n[5]) / k }; };
  return { ida: (p) => por(m, (p.x - x0) / W, 1 - p.y / H), vuelta: (p) => { const r = por(c, p.x, p.y); return { x: x0 + r.x * W, y: (1 - r.y) * H }; } };
}
/** Las cuatro esquinas tienen que formar un cuadrilátero sin cruces. */
export const cuadroValido = (q: Punto[]) => { const s = q.map((a, i) => { const b = q[(i + 1) % 4], c = q[(i + 2) % 4]; return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); }); return s.every((v) => v > 1e-4); };
