/**
 * Diseño automático: amuebla cada habitación con su forma real, sin tapar puertas y dejando sitio para pasar.
 * No usa IA ni internet. Se prueban muchas posiciones junto a cada pared y se queda la mejor puntuada.
 */
import type { Aviso } from './avisos';
import { ficha } from './catalogo';
import { area, centroide, dentro, dist, distPoligono, estanciaEn, hayParedEntre, interseccion, limites, proyectar, rectangulo, redondear } from './geometria';
import { nuevoId, type Estancia, type Mueble, type Proyecto, type Punto } from './tipos';

/** Distancias de comodidad, en metros. No son norma. */
export const COMODIDAD = {
  paso: 0.8, ladoCama: 0.6, sofaMesa: 0.42, frenteArmario: 0.9, frenteAparato: 0.6, silla: 0.75,
  fuentes: [
    { titulo: 'Idealista: distancias entre muebles', url: 'https://www.idealista.com/news/node/884072' },
    { titulo: 'Hola Decoración: guía de medidas', url: 'https://www.hola.com/decoracion/20260327887644/guia-medidas-clave-distancias-decoracion-casa-am/' },
  ],
};

export interface Tramo { a: Punto; b: Punto; L: number; u: Punto; n: Punto; rot: number; puertas: [number, number][]; ventanas: [number, number][]; macizo: (t: number) => boolean }
const en = (s: Tramo, t: number, d = 0): Punto => ({ x: s.a.x + s.u.x * t + s.n.x * d, y: s.a.y + s.u.y * t + s.n.y * d });
const esArmario = (e: Estancia) => e.tipo === 'otro' && /armario|vestidor|empotrad/i.test(e.nombre);

/** La habitación hasta la cara de las paredes. Hay planos que la dibujan por el eje, y los muebles se meterían en el muro. */
export function interior(e: Estancia, p: Proyecto): Estancia {
  const N = e.puntos.length, paredes = p.paredes.filter((w) => w.estado !== 'demoler'), lados = e.puntos.map((a, i) => {
    const b = e.puntos[(i + 1) % N], L = dist(a, b) || 1e-6, u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }; let n = { x: -u.y, y: u.x }, m = 0; if (!dentro({ x: (a.x + b.x) / 2 + n.x * 0.04, y: (a.y + b.y) / 2 + n.y * 0.04 }, e.puntos)) n = { x: -n.x, y: -n.y };
    for (const w of paredes) {
      const Lw = dist(w.a, w.b); if (Lw < 0.05 || Math.abs(((w.b.x - w.a.x) * u.y - (w.b.y - w.a.y) * u.x) / Lw) > 0.05) continue;
      const t = [w.a, w.b].map((q) => (q.x - a.x) * u.x + (q.y - a.y) * u.y).sort((x, y) => x - y), d = ((w.a.x + w.b.x) / 2 - a.x) * n.x + ((w.a.y + w.b.y) / 2 - a.y) * n.y;
      if (Math.min(L, t[1]) - Math.max(0, t[0]) > Math.min(0.3, L / 2) && Math.abs(d) < w.grosor / 2 + 0.05) m = Math.max(m, d + w.grosor / 2);
    }
    return { a: { x: a.x + n.x * m, y: a.y + n.y * m }, u, m };
  });
  if (lados.every((l) => l.m < 0.012)) return e;
  const puntos = lados.map((l, i) => { const k = lados[(i + N - 1) % N], den = k.u.x * l.u.y - k.u.y * l.u.x; if (Math.abs(den) < 0.02) return l.a; const t = ((l.a.x - k.a.x) * l.u.y - (l.a.y - k.a.y) * l.u.x) / den; return { x: k.a.x + k.u.x * t, y: k.a.y + k.u.y * t }; });
  // En rincones muy raros el contorno se cruzaría consigo mismo: mejor dejarlo como estaba.
  const antes = area(e.puntos), ahora = area(puntos); return ahora > antes * 0.5 && ahora <= antes ? { ...e, puntos } : e;
}

/** Lados de la habitación con sus puertas y ventanas. `n` apunta hacia dentro. */
export function tramos(e: Estancia, p: Proyecto): Tramo[] {
  const paredes = p.paredes.filter((w) => w.estado !== 'demoler');
  return e.puntos.map((a, i): Tramo => {
    const b = e.puntos[(i + 1) % e.puntos.length], L = dist(a, b) || 1e-6, u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    let n = { x: -u.y, y: u.x };
    if (!dentro({ x: (a.x + b.x) / 2 + n.x * 0.04, y: (a.y + b.y) / 2 + n.y * 0.04 }, e.puntos)) n = { x: -n.x, y: -n.y };
    const s: Tramo = { a, b, L, u, n, rot: (Math.atan2(n.x, -n.y) * 180) / Math.PI, puertas: [], ventanas: [], macizo: (t) => paredes.some((w) => proyectar(en(s, t), w.a, w.b).d <= w.grosor / 2 + 0.08) };
    for (const h of p.huecos) {
      const w = paredes.find((x) => x.id === h.paredId); if (!w) continue;
      const c = { x: w.a.x + (w.b.x - w.a.x) * h.pos, y: w.a.y + (w.b.y - w.a.y) * h.pos }, Lw = dist(w.a, w.b) || 1;
      if (Math.abs(((w.b.x - w.a.x) * u.y - (w.b.y - w.a.y) * u.x) / Lw) > 0.25) continue;
      const t = (c.x - a.x) * u.x + (c.y - a.y) * u.y, d = Math.abs((c.x - a.x) * u.y - (c.y - a.y) * u.x);
      if (d > w.grosor / 2 + 0.15 || t < -h.ancho / 2 || t > L + h.ancho / 2) continue;
      (h.tipo === 'puerta' || h.antepecho < 0.3 ? s.puertas : s.ventanas).push([t - h.ancho / 2, t + h.ancho / 2]);
      if (h.tipo === 'ventana' && h.antepecho < 0.3) s.ventanas.push([t - h.ancho / 2, t + h.ancho / 2]);
    }
    return s;
  });
}

type Caja = Pick<Mueble, 'x' | 'y' | 'ancho' | 'fondo' | 'rot'> & { z0?: number; z1?: number };
const cajaDe = (m: Mueble): Caja => { const f = ficha(m.tipo); return { ...m, z0: f.z ?? 0, z1: (f.z ?? 0) + m.alto }; };
/** ¿Se pisan dos rectángulos girados? (ejes separadores) */
export function sePisan(a: Caja, b: Caja, margen = 0.01): boolean {
  if ((a.z0 ?? 0) >= (b.z1 ?? 9) - 0.01 || (b.z0 ?? 0) >= (a.z1 ?? 9) - 0.01) return false;
  const A = rectangulo(a), B = rectangulo(b);
  for (const q of [A, B]) for (let i = 0; i < 2; i++) {
    const L = dist(q[i], q[i + 1]) || 1, ex = { x: (q[i + 1].x - q[i].x) / L, y: (q[i + 1].y - q[i].y) / L }, pr = (r: Punto[]) => { const v = r.map((c) => c.x * ex.x + c.y * ex.y); return [Math.min(...v), Math.max(...v)]; };
    const [a0, a1] = pr(A), [b0, b1] = pr(B);
    if (a1 - margen <= b0 || b1 - margen <= a0) return false;
  }
  return true;
}
/** ¿Está el rectángulo entero dentro del contorno? */
export function cabeEn(c: Caja, pol: Punto[]): boolean {
  const r = rectangulo({ ...c, ancho: Math.max(0.01, c.ancho - 0.02), fondo: Math.max(0.01, c.fondo - 0.02) });
  if (!r.every((q) => dentro(q, pol))) return false;
  if (pol.some((q) => dentro(q, r))) return false;
  return !r.some((q, i) => pol.some((v, j) => interseccion(q, r[(i + 1) % 4], v, pol[(j + 1) % pol.length])));
}
const frente = (m: Caja, d: number): Caja => { const r = (m.rot * Math.PI) / 180, k = m.fondo / 2 + d / 2; return { x: m.x + Math.sin(r) * k, y: m.y - Math.cos(r) * k, ancho: m.ancho, fondo: d, rot: m.rot }; };

/** Una habitación en proceso de amueblarse. */
class Sala {
  lados: Tramo[]; puestos: Mueble[] = []; zonas: Caja[] = []; puertas: Punto[] = []; centro: Punto;
  readonly e: Estancia;
  constructor(e0: Estancia, readonly p: Proyecto, readonly variante: number, fijos: Mueble[]) {
    const e = this.e = interior(e0, p); this.lados = tramos(e, p); this.centro = centroide(e.puntos); this.puestos.push(...fijos);
    for (const s of this.lados) for (const [i, f] of s.puertas) {
      const c = en(s, (i + f) / 2, 0.4); this.puertas.push(en(s, (i + f) / 2)); this.zonas.push({ ...c, ancho: f - i + 0.06, fondo: 0.8, rot: s.rot });
    }
    // Delante de un armario empotrado hay que poder abrirlo.
    for (const o of p.estancias) if (o.id !== e.id && esArmario(o)) for (const s of this.lados) {
      const m = en(s, s.L / 2, -0.12); if (s.L > 0.6 && dentro(m, o.puntos) && !s.macizo(s.L / 2)) this.zonas.push({ ...en(s, s.L / 2, 0.35), ancho: s.L, fondo: 0.7, rot: s.rot });
    }
  }
  /** Ruido estable: cada variante prefiere sitios distintos. */
  ruido(i: number, t: number, peso = 1) { if (!this.variante) return 0; const x = Math.sin(i * 91.7 + Math.round(t) * 37.3 + this.variante * 53.1) * 9871; return (x - Math.floor(x)) * peso; }
  libre(m: Caja, zonas = true, menos: Mueble[] = []) { return cabeEn(m, this.e.puntos) && !this.puestos.some((o) => !menos.includes(o) && !ficha(o.tipo).libre && sePisan(m, cajaDe(o))) && !(zonas && this.zonas.some((z) => sePisan(m, z))); }
  poner(m: Mueble) { this.puestos.push(m); return m; }
  /** Prueba posiciones pegadas a cada pared y devuelve la mejor. */
  buscar(tipo: string, puntua: (c: { m: Mueble; s: Tramo; i: number; t: number }) => number | null, medidas: Partial<Mueble> = {}, op: { frente?: number; alto?: boolean; separa?: number } = {}): Mueble | null {
    const f = ficha(tipo), base = { ancho: f.ancho, fondo: f.fondo, alto: f.alto, ...medidas };
    let mejor: { m: Mueble; v: number } | null = null;
    this.lados.forEach((s, i) => {
      if (s.L < base.ancho - 0.005) return;
      const w = base.ancho / 2, n = Math.max(1, Math.round((s.L - base.ancho) / 0.05));
      for (let k = 0; k <= n; k++) {
        const t = w + ((s.L - base.ancho) * k) / n;
        if (![0.05, 0.5, 0.95].every((q) => s.macizo(t - w + base.ancho * q))) continue;
        if (s.puertas.some(([x, y]) => t + w > x && t - w < y)) continue;
        if (op.alto && s.ventanas.some(([x, y]) => t + w > x && t - w < y)) continue;
        const m: Mueble = { id: '', tipo, ...en(s, t, base.fondo / 2 + (op.separa ?? 0.01)), ...base, rot: s.rot };
        if (!this.libre(cajaDe(m)) || (op.frente && !this.libre(frente(m, op.frente), false))) continue;
        const v = puntua({ m, s, i, t }); if (v === null) continue;
        const total = v + this.ruido(i, t, 1.8);
        if (!mejor || total > mejor.v) mejor = { m, v: total };
      }
    });
    const r = mejor as { m: Mueble } | null; return r && { ...r.m, id: nuevoId(), x: redondear(r.m.x, 3), y: redondear(r.m.y, 3), rot: redondear(r.m.rot, 1) };
  }
  hastaPuerta(q: Punto) { return this.puertas.length ? Math.min(...this.puertas.map((d) => dist(d, q))) : 2; }
  /** Pone algo en coordenadas del mueble de referencia (x a lo ancho, y hacia la pared). */
  junto(ref: Caja, tipo: string, x: number, y: number, medidas: Partial<Mueble> = {}, giro = 0): Mueble {
    const r = (ref.rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), f = ficha(tipo);
    return { id: nuevoId(), tipo, ancho: f.ancho, fondo: f.fondo, alto: f.alto, ...medidas, x: redondear(ref.x + x * c - y * s, 3), y: redondear(ref.y + x * s + y * c, 3), rot: redondear(ref.rot + giro, 1) };
  }
  siCabe(m: Mueble, zonas = true) { if (!this.libre(cajaDe(m), zonas)) return null; return this.poner(m); }
  adornos(cuadros: boolean) {
    const techo = this.p.vivienda.alturaTecho;
    for (const s of this.lados) for (const [i, f] of s.ventanas) {
      const w = Math.min(s.L, f - i + 0.4), t = Math.min(s.L - w / 2, Math.max(w / 2, (i + f) / 2));
      this.puestos.push({ id: nuevoId(), tipo: 'cortina', ...en(s, t, 0.07), ancho: w, fondo: 0.1, alto: Math.min(2.4, techo - 0.12), rot: s.rot });
    }
    if (cuadros) { const c = this.puestos.find((m) => ['cama-doble', 'cama', 'sofa'].includes(m.tipo)); if (c && this.pegado(c)) { const q = this.junto(c, 'cuadro', 0, c.fondo / 2 - 0.005, { ancho: Math.min(1, c.ancho * 0.6) }); if (!this.sobreHueco(q)) this.puestos.push(q); } }
  }
  pegado(m: Mueble) { return this.lados.some((s) => { const r = (m.rot * Math.PI) / 180, q = { x: m.x - Math.sin(r) * (m.fondo / 2), y: m.y + Math.cos(r) * (m.fondo / 2) }; return proyectar(q, s.a, s.b).d < 0.06; }); }
  sobreHueco(m: Mueble) { return this.lados.some((s) => { const r = proyectar(m, s.a, s.b); return r.d < 0.12 && [...s.ventanas, ...s.puertas].some(([x, y]) => r.t * s.L + m.ancho / 2 > x && r.t * s.L - m.ancho / 2 < y); }); }
  planta() { const m = this.buscar('planta', ({ m: q, s, t }) => (Math.min(t, s.L - t) < 0.35 ? 2 : 0) + (s.ventanas.length ? 1 : 0) + Math.min(2, this.hastaPuerta(q)) * 0.5); if (m) this.poner(m); }
}

function dormitorio(s: Sala) {
  const m2 = area(s.e.puntos), empotrado = s.p.estancias.some((o) => esArmario(o) && Math.min(...o.puntos.map((q) => distPoligono(q, s.e.puntos))) < 0.2);
  let cama: Mueble | null = null;
  for (const [tipo, ancho, fondo, lado] of [['cama-doble', 1.5, 2, 0.6], ['cama-doble', 1.35, 1.9, 0.6], ['cama-doble', 1.35, 1.9, 0.45], ['cama', 0.9, 1.9, 0]] as const) {
    if (tipo === 'cama-doble' && m2 < 7) continue;
    cama = s.buscar(tipo, ({ m, s: l, t }) => {
      if (lado && !([-1, 1] as const).every((d) => { const q = s.junto(m, 'mesita', d * (m.ancho / 2 + lado / 2 + 0.01), 0, { ancho: lado, fondo: m.fondo, alto: 1 }); return s.libre(cajaDe(q), false); })) return null;
      const bajoVentana = l.ventanas.some(([x, y]) => t + m.ancho / 2 > x && t - m.ancho / 2 < y);
      return Math.min(3, s.hastaPuerta(m)) + (bajoVentana ? -1.5 : 0) - (lado ? Math.abs(t - l.L / 2) * 0.6 : Math.min(t, l.L - t)) + Math.min(l.L, 4) * 0.2;
    }, { ancho, fondo }, { frente: 0.55 });
    if (cama) break;
  }
  if (cama) {
    s.poner(cama);
    for (const d of [-1, 1]) for (const ancho of [0.45, 0.35]) if (s.siCabe(s.junto(cama, 'mesita', d * (cama.ancho / 2 + ancho / 2 + 0.03), cama.fondo / 2 - 0.2, { ancho }))) break;
    for (const d of [-1, 1]) s.zonas.push({ ...s.junto(cama, 'mesita', d * (cama.ancho / 2 + 0.3), -0.2), ancho: 0.6, fondo: cama.fondo - 0.4 });
    s.zonas.push(frente(cama, 0.6));
  }
  if (!empotrado) for (const ancho of [1.8, 1.5, 1.2, 1, 0.8]) { const a = s.buscar('armario', ({ s: l, t }) => 2 - Math.min(t, l.L - t), { ancho }, { frente: 0.6, alto: true }); if (a) { s.poner(a); s.zonas.push(frente(a, 0.6)); break; } }
  for (const [tipo, ancho] of [['comoda', 1.1], ['escritorio', 1], ['comoda', 0.8]] as const) { const c = s.buscar(tipo, ({ s: l, t }) => (l.ventanas.length ? 0.6 : 0) - Math.abs(t - l.L / 2) * 0.2, { ancho }, { frente: 0.6 }); if (c) { s.poner(c); if (tipo === 'escritorio') s.siCabe(s.junto(c, 'silla', 0, -c.fondo / 2 - 0.15, {}, 180), false); break; } }
  if (cama && cama.tipo === 'cama-doble') s.puestos.unshift(s.junto(cama, 'alfombra', 0, -cama.fondo / 2 + 0.55, { ancho: cama.ancho + 0.9, fondo: 1.4 }));
  if (!cabeAlfombra(s)) s.puestos = s.puestos.filter((m) => m.tipo !== 'alfombra');
  s.planta(); s.adornos(true);
}
/** Encoge la alfombra hasta que quepa. */
function cabeAlfombra(s: Sala) { const a = s.puestos.find((m) => m.tipo === 'alfombra'); if (!a) return true; for (let k = 0; k < 8; k++) { if (cabeEn(a, s.e.puntos)) return true; a.ancho *= 0.9; a.fondo *= 0.93; } return false; }

/** Muebles de cocina en fila; lo que no cabe en la primera pared va a la segunda. */
function cocina(s: Sala) {
  const bajante = s.p.muebles.find((m) => m.tipo === 'bajante'), bano = s.p.estancias.find((e) => e.tipo === 'bano'), agua: Punto = bajante ?? (bano ? centroide(bano.puntos) : s.centro);
  const filas = [
    [['fregadero', 0.6], ['lavavajillas', 0.6], ['cocina', 0.6], ['mueble-bajo', 0.6]], [['fregadero', 0.6], ['lavavajillas', 0.6], ['cocina', 0.6]], [['fregadero', 0.6], ['cocina', 0.6]],
  ] as [string, number][][], segunda = [[['frigorifico', 0.6], ['lavadora', 0.6], ['mueble-bajo', 0.6]], [['frigorifico', 0.6], ['lavadora', 0.6]], [['frigorifico', 0.6]]] as [string, number][][];
  const fila = (piezas: [string, number][], puntua: (m: Mueble, l: Tramo) => number, alto: boolean) => {
    const ancho = piezas.reduce((a, [, w]) => a + w, 0), g = s.buscar('mueble-bajo', ({ m, s: l, t }) => puntua(m, l) - Math.min(t - ancho / 2, l.L - t - ancho / 2) * 4, { ancho, fondo: 0.6, alto: alto ? 1.9 : 0.9 }, { frente: 1, alto });
    if (!g) return null;
    // El extremo más cercano al agua lleva el fregadero.
    const izq = s.junto(g, 'silla', -ancho / 2, 0), der = s.junto(g, 'silla', ancho / 2, 0), lista = dist(izq, agua) <= dist(der, agua) ? piezas : [...piezas].reverse();
    let x = -ancho / 2; const puestos = lista.map(([tipo, w]) => { const f = ficha(tipo), m = s.junto(g, tipo, x + w / 2, g.fondo / 2 - f.fondo / 2, { ancho: w }); x += w; return s.poner(m); });
    return { g, puestos };
  };
  const huecoAlLado = (l: Tramo) => (l.L < 3.2 ? 0.8 : 0);
  let uno: ReturnType<typeof fila> = null;
  for (const f of filas) { uno = fila(f, (m, l) => 4 - dist(m, agua) + huecoAlLado(l), false); if (uno) break; }
  if (!uno) return null;
  s.zonas.push(frente(uno.g, 0.95));
  let dos: ReturnType<typeof fila> = null;
  for (const f of segunda) { dos = fila(f, (m, l) => 5 - dist(m, uno!.g) * 1.2 + huecoAlLado(l) + (Math.abs(l.rot - uno!.g.rot) < 1 ? 0.8 : 0), true); if (dos) { s.zonas.push(frente(dos.g, 0.9)); break; } }
  for (const f of [uno, dos]) for (const m of f?.puestos ?? []) if (['fregadero', 'lavavajillas', 'mueble-bajo'].includes(m.tipo)) { const a = s.junto(m, 'mueble-alto', 0, m.fondo / 2 - 0.175, { ancho: m.ancho }); if (!s.sobreHueco(s.junto(m, 'cuadro', 0, m.fondo / 2, { ancho: m.ancho }))) s.siCabe(a, false); }
  const lav = dos?.puestos.find((m) => m.tipo === 'lavadora');
  if (lav && !s.p.muebles.some((m) => m.tipo === 'termo')) s.siCabe(s.junto(lav, 'termo', 0, lav.fondo / 2 - 0.23), false);
  return uno.g;
}

function salon(s: Sala, conCocina: Mueble | null) {
  let mejor: { sofa: Mueble; tv: Mueble; v: number } | null = null;
  const lejosCocina = (m: Punto) => (conCocina ? Math.min(3, dist(m, conCocina)) * 0.8 : 0);
  for (const ancho of [2.1, 1.8, 1.5]) {
    const sofas: { m: Mueble; v: number }[] = [], tvs: { m: Mueble; v: number }[] = [];
    s.buscar('sofa', ({ m, s: l, t, i }) => { sofas.push({ m, v: lejosCocina(m) - (l.ventanas.some(([x, y]) => t > x && t < y) ? 0.4 : 0) + s.ruido(i, t, 0.8) }); return 0; }, { ancho }, { frente: 0.5 });
    for (const w of [1.6, 1.2]) s.buscar('tv', ({ m, s: l, t }) => { tvs.push({ m, v: (w - 1.2) - (l.ventanas.some(([x, y]) => t > x && t < y) ? 1 : 0) }); return 0; }, { ancho: w }, { frente: 0.5 });
    for (const a of sofas) for (const b of tvs) {
      const giro = Math.abs((((a.m.rot - b.m.rot) % 360) + 360) % 360 - 180); if (giro > 30) continue;
      const r = (a.m.rot * Math.PI) / 180, dx = b.m.x - a.m.x, dy = b.m.y - a.m.y, lat = Math.abs(dx * Math.cos(r) + dy * Math.sin(r)), d = dx * Math.sin(r) - dy * Math.cos(r);
      if (d < 1.9 || d > 5 || lat > 0.5) continue;
      const v = a.v + b.v - lat * 1.5 - Math.abs(d - 2.7) * 0.6 - giro * 0.01;
      if (!mejor || v > mejor.v) mejor = { sofa: a.m, tv: b.m, v };
    }
    if (mejor) break;
  }
  const g = mejor as { sofa: Mueble; tv: Mueble } | null;
  let sofa: Mueble | null = null;
  if (g) {
    sofa = s.poner({ ...g.sofa, id: nuevoId() }); s.poner({ ...g.tv, id: nuevoId() });
  } else { sofa = s.buscar('sofa', ({ m }) => lejosCocina(m), { ancho: 1.5 }, { frente: 0.8 }); if (sofa) s.poner(sofa); }
  if (sofa) {
    const mesa = s.junto(sofa, 'mesa-centro', 0, -sofa.fondo / 2 - COMODIDAD.sofaMesa - 0.25);
    s.siCabe(mesa); s.puestos.unshift(s.junto(sofa, 'alfombra', 0, -sofa.fondo / 2 - 0.55, { ancho: sofa.ancho + 0.3, fondo: 1.6 }));
    if (!cabeAlfombra(s)) s.puestos = s.puestos.filter((m) => m.tipo !== 'alfombra');
    s.zonas.push({ ...s.junto(sofa, 'silla', 0, -sofa.fondo / 2 - 0.7), ancho: sofa.ancho, fondo: 1.4 });
    for (const d of [-1, 1]) if (s.siCabe(s.junto(sofa, 'lampara-pie', d * (sofa.ancho / 2 + 0.25), sofa.fondo / 2 - 0.25))) break;
  }
  comedor(s, conCocina); 
  const est = s.buscar('estanteria', ({ s: l, t }) => 1 - Math.min(t, l.L - t), {}, { frente: 0.6, alto: true }); if (est && area(s.e.puntos) > 14) s.poner(est);
  s.planta(); s.adornos(true);
}

/** Mesa y sillas en el hueco libre que deje pasar por alrededor. */
function comedor(s: Sala, cerca: Mueble | null) {
  const xs = s.e.puntos.map((q) => q.x), ys = s.e.puntos.map((q) => q.y), giros = [...new Set(s.lados.filter((l) => l.L > 1.5).map((l) => Math.round((((l.rot % 180) + 180) % 180) * 10) / 10))];
  for (const [tipo, ancho, fondo, holgura, sillas] of [['mesa', 1.6, 0.85, 0.75, 6], ['mesa', 1.4, 0.8, 0.7, 4], ['mesa', 1.2, 0.75, 0.6, 4], ['mesa-redonda', 0.9, 0.9, 0.55, 2]] as const) {
    if (sillas === 6 && area(s.e.puntos) < 26) continue;
    let mejor: { m: Mueble; v: number } | null = null;
    for (const rot of giros) for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.15) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.15) {
      const m: Mueble = { id: '', tipo, x, y, ancho, fondo, alto: 0.75, rot };
      if (!s.libre({ ...m, ancho: ancho + (tipo === 'mesa' ? 0.5 : holgura * 2), fondo: fondo + holgura * 2 })) continue;
      const v = (cerca ? -dist(m, cerca) * 0.7 : 0) + Math.min(1.5, s.hastaPuerta(m)) * 0.5 + s.ruido(Math.round(x), y, 1.2);
      if (!mejor || v > mejor.v) mejor = { m, v };
    }
    const g = mejor as { m: Mueble } | null; if (!g) continue;
    const mesa = s.poner({ ...g.m, id: nuevoId(), x: redondear(g.m.x, 3), y: redondear(g.m.y, 3) }), col = tipo === 'mesa-redonda' ? [0] : sillas === 6 ? [-0.5, 0, 0.5] : [-0.33, 0.33];
    for (const d of col) for (const l of [-1, 1]) s.poner(s.junto(mesa, 'silla', d * (sillas === 6 ? 1 : ancho * 0.75), l * (fondo / 2 + 0.12), {}, l < 0 ? 180 : 0));
    s.zonas.push({ ...mesa, ancho: ancho + 0.6, fondo: fondo + 1.4 });
    return;
  }
  // Si no hay sitio en medio, pegada a la pared.
  for (const ancho of [1.4, 1.2, 1]) {
    const mesa = s.buscar('mesa', ({ m }) => (cerca ? -dist(m, cerca) * 0.7 : 0), { ancho, fondo: 0.7 }, { frente: 0.75 }); if (!mesa) continue;
    s.poner(mesa);
    for (const c of [...[-0.25, 0.25].map((d) => s.junto(mesa, 'silla', d * ancho, -0.35 - 0.12, {}, 180)), ...[-1, 1].map((l) => s.junto(mesa, 'silla', l * (ancho / 2 + 0.12), 0, {}, l * 90))]) if (s.libre(cajaDe(c), true, [mesa])) s.poner(c);
    s.zonas.push(frente(mesa, 0.8)); return;
  }
}

function bano(s: Sala) {
  const m2 = area(s.e.puntos), bajante = s.p.muebles.find((m) => m.tipo === 'bajante');
  let ducha: Mueble | null = null;
  // Si un lado corto lo permite, la ducha ocupa todo el frente.
  for (const l of s.lados) if (l.L >= 1 && l.L <= 1.5 && s.hastaPuerta(en(l, l.L / 2)) > 1.2) { const w = Math.floor((l.L - 0.03) * 100) / 100; const d = s.buscar('ducha', ({ m, s: x }) => (x === l ? s.hastaPuerta(m) : null), { ancho: w, fondo: 0.8 }); if (d && (!ducha || s.hastaPuerta(d) > s.hastaPuerta(ducha))) ducha = d; }
  for (const [ancho, fondo] of [[1.2, 0.8], [0.8, 1.2], [1, 0.8], [0.8, 0.8]]) if (!ducha) ducha = s.buscar('ducha', ({ m, s: l, t }) => s.hastaPuerta(m) - Math.min(t - ancho / 2, l.L - t - ancho / 2) * 3, { ancho, fondo });
  if (ducha) { s.poner(ducha); s.zonas.push(frente(ducha, 0.5)); }
  const wc = s.buscar('inodoro', ({ m, s: l, t }) => (bajante ? 4 - dist(m, bajante) * 3 : 1 + s.hastaPuerta(m) * 0.3) - (Math.min(t, l.L - t) < 0.3 ? 0.4 : 0), {}, { frente: 0.5 });
  if (wc) s.poner(wc);
  // Primero, sitios que no quiten espacio delante del inodoro; si no hay, el mejor que quede.
  busca: for (const deja of [true, false]) for (const ancho of m2 > 4.5 ? [0.8, 0.6, 0.45] : [0.6, 0.45]) {
    const l = s.buscar('lavabo', ({ m }) => (deja && wc && sePisan(frente(wc, 0.55), cajaDe(m), 0) ? null : -(wc ? Math.abs(dist(m, wc) - 0.75) : 0) + (wc && m.rot === wc.rot ? 0.6 : 0) + (ducha ? Math.min(1, dist(m, ducha)) * 0.3 : 0)), { ancho }, { frente: 0.5 }); if (l) { s.poner(l); break busca; }
  }
}

function armarioEmpotrado(s: Sala) { for (const fondo of [0.6, 0.55, 0.5, 0.45, 0.4]) for (let ancho = 2.4; ancho > 0.7; ancho -= 0.1) { const a = s.buscar('armario', ({ m }) => m.ancho, { ancho: redondear(ancho, 2), fondo }); if (a) { s.poner(a); return; } } }
function entrada(s: Sala) { const z = s.buscar('zapatero', ({ s: l }) => l.L * 0.1, {}, { frente: 0.75 }); if (z) { s.poner(z); s.puestos.push(s.junto(z, 'espejo', 0, z.fondo / 2 - 0.01, { alto: 0.7, ancho: 0.6 })); } s.adornos(false); }

const FIJOS = ['bajante', 'llave', 'termo'];
/** Tipos que coloca el diseño automático y que, por tanto, sustituye al repetirlo. */
const sustituible = (m: Mueble) => !FIJOS.includes(m.tipo);

/** Amuebla una habitación o toda la vivienda. Sustituye los muebles que hubiera en ellas. */
export function amueblar(p: Proyecto, soloId?: string, variante = 0): number {
  const salas = p.estancias.filter((e) => !soloId || e.id === soloId), hayCocina = p.estancias.some((e) => e.tipo === 'cocina');
  const abierta = hayCocina ? null : [...p.estancias.filter((e) => e.tipo === 'salon')].sort((a, b) => Number(/cocina/i.test(b.nombre)) - Number(/cocina/i.test(a.nombre)) || area(b.puntos) - area(a.puntos))[0];
  let n = 0;
  // El baño primero: la cocina busca estar cerca de sus desagües.
  const orden = [...salas].sort((a, b) => Number(b.tipo === 'bano') - Number(a.tipo === 'bano'));
  for (const e of orden) {
    const dentroDe = (m: Mueble) => estanciaEn(m, p.estancias)?.id === e.id;
    p.muebles = p.muebles.filter((m) => !dentroDe(m) || !sustituible(m));
    const s = new Sala(e, p, variante, p.muebles.filter(dentroDe)), previos = s.puestos.length;
    if (e.tipo === 'dormitorio') dormitorio(s); else if (e.tipo === 'bano') bano(s); else if (e.tipo === 'cocina') { const g = cocina(s); if (area(e.puntos) > 9) comedor(s, g); s.adornos(false); }
    else if (e.tipo === 'salon') salon(s, e === abierta ? cocina(s) : null); else if (e.tipo === 'vestibulo' || e.tipo === 'pasillo') entrada(s); else if (esArmario(e)) armarioEmpotrado(s);
    const nuevos = s.puestos.filter((m) => !p.muebles.includes(m)); n += s.puestos.length - previos;
    // Las alfombras, primero: en el plano se dibujan debajo.
    p.muebles = [...nuevos.filter((m) => m.tipo === 'alfombra'), ...p.muebles, ...nuevos.filter((m) => m.tipo !== 'alfombra')];
  }
  return n;
}

/** Muebles que tienen sentido juntos: si no se dice dónde, se busca sitio al lado. */
const PAREJA: Record<string, string[]> = { sillon: ['mesa-centro', 'sofa'], 'mesa-centro': ['sofa'], 'lampara-pie': ['sillon', 'sofa', 'cama-doble', 'cama'], alfombra: ['sofa', 'cama-doble', 'cama'], silla: ['mesa', 'mesa-redonda', 'escritorio'], mesita: ['cama-doble', 'cama'] };

/** Mejor sitio libre para un mueble en una habitación, cerca de `junto` si se indica. */
export function mejorSitio(p: Proyecto, tipo: string, e: Estancia, pegado?: Punto, medidas: Partial<Mueble> = {}): Mueble | null {
  const s = new Sala(e, p, 0, p.muebles.filter((m) => estanciaEn(m, p.estancias)?.id === e.id)), f = ficha(tipo);
  const dentro = p.muebles.filter((m) => estanciaEn(m, p.estancias)?.id === e.id), junto: Punto | undefined = pegado ?? (PAREJA[tipo] ?? []).map((t) => dentro.find((m) => m.tipo === t)).find(Boolean);
  const cerca = (m: Punto) => (junto ? -dist(m, junto) * 2 : 0);
  if (f.pared || tipo === 'planta' || tipo === 'lampara-pie' || tipo === 'sillon') { const r = s.buscar(tipo, ({ m, t, s: l }) => cerca(m) + Math.min(1.5, s.hastaPuerta(m)) - (tipo === 'planta' ? Math.min(t, l.L - t) : 0), medidas, { frente: f.libre ? undefined : 0.5 }) ?? s.buscar(tipo, ({ m }) => cerca(m), medidas); if (r) return r; }
  const xs = e.puntos.map((q) => q.x), ys = e.puntos.map((q) => q.y); let mejor: { m: Mueble; v: number } | null = null;
  const giros = [...new Set(s.lados.filter((l) => l.L > 1).map((l) => Math.round(l.rot)))];
  for (const rot of giros) for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.1) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.1) {
    const m: Mueble = { id: '', tipo, x, y, ancho: f.ancho, fondo: f.fondo, alto: f.alto, ...medidas, rot };
    if (f.libre ? !cabeEn(m, e.puntos) : !s.libre({ ...m, ancho: m.ancho + 0.1, fondo: m.fondo + 0.1 })) continue;
    const v = cerca(m) - dist(m, s.centro) * 0.5; if (!mejor || v > mejor.v) mejor = { m, v };
  }
  const g = mejor as { m: Mueble } | null; return g && { ...g.m, id: nuevoId(), x: redondear(g.m.x, 3), y: redondear(g.m.y, 3) };
}

const deExterior = (m: Mueble) => ficha(m.tipo).grupo === 'exterior';
/** Lo que se dibuja del edificio, sin contar los muebles. */
const caja = (p: Proyecto) => limites({ ...p, fondo: null, muebles: [], electricos: [], tuberias: [] });
/** Lo de exterior puede ir alrededor de la casa, pero no perderse de vista. */
const JARDIN = 12;
function cercaDeCasa(p: Proyecto, q: Punto): Punto { const l = caja(p); return l ? { x: Math.min(l.x1 + JARDIN, Math.max(l.x0 - JARDIN, q.x)), y: Math.min(l.y1 + JARDIN, Math.max(l.y0 - JARDIN, q.y)) } : q; }
const masCercana = (p: Proyecto, q: Punto) => [...p.estancias].sort((a, b) => distPoligono(q, a.puntos) - distPoligono(q, b.puntos))[0] as Estancia | undefined;

/** Muebles que han quedado fuera de todas las habitaciones. */
export function mueblesFuera(p: Proyecto): Mueble[] {
  if (!p.estancias.length) return [];
  return p.muebles.filter((m) => {
    if (FIJOS.includes(m.tipo) || estanciaEn(m, p.estancias)) return false;
    if (deExterior(m)) { const c = cercaDeCasa(p, m); return dist(c, m) > 0.01; }
    return Math.min(...p.estancias.map((e) => distPoligono(m, e.puntos))) > 0.3;
  });
}

/** Devuelve a la casa lo que esté fuera, buscando un hueco libre en la habitación que le va. */
export function meterDentro(p: Proyecto): number {
  const fuera = mueblesFuera(p);
  for (const m of fuera) {
    if (deExterior(m)) { Object.assign(m, cercaDeCasa(p, m)); continue; }
    const g = ficha(m.tipo).grupo, va = g === 'dormir' ? 'dormitorio' : g === 'bano' ? 'bano' : g === 'cocina' ? 'cocina' : null, resto = { ...p, muebles: p.muebles.filter((x) => x !== m && estanciaEn(x, p.estancias)) };
    const salas = p.estancias.filter((e) => e.tipo !== 'terraza' && !esArmario(e)).sort((a, b) => Number(b.tipo === va) - Number(a.tipo === va) || distPoligono(m, a.puntos) - distPoligono(m, b.puntos)), medidas = { ancho: m.ancho, fondo: m.fondo, alto: m.alto };
    let sitio: Pick<Mueble, 'x' | 'y' | 'rot'> | null = null; for (const e of salas) { sitio = mejorSitio(resto, m.tipo, e, undefined, medidas); if (sitio) break; }
    const { x, y, rot } = sitio ?? encajarMueble(p, m, m); Object.assign(m, { x: redondear(x, 3), y: redondear(y, 3), rot: redondear(rot, 1) });
  }
  return fuera.length;
}

/** Mover sin imán (plano, flechas o medidas): solo corrige si el mueble acaba fuera de la casa. Entre habitaciones sin dibujar se deja libre. */
export function moverMueble(p: Proyecto, m: Mueble, q: Punto): Pick<Mueble, 'x' | 'y' | 'rot'> {
  const l = caja(p); if (!l || FIJOS.includes(m.tipo) || estanciaEn(q, p.estancias)) return { x: q.x, y: q.y, rot: m.rot };
  const lejos = q.x < l.x0 - 0.3 || q.x > l.x1 + 0.3 || q.y < l.y0 - 0.3 || q.y > l.y1 + 0.3;
  return lejos || deExterior(m) || estanciaEn(m, p.estancias) ? encajarMueble(p, m, q) : { x: q.x, y: q.y, rot: m.rot };
}

/** Al arrastrar: se queda dentro de la casa y, si va contra la pared, se pega y se gira solo. */
export function encajarMueble(p: Proyecto, m: Mueble, q: Punto, op: { /** Visto desde dentro, no atraviesa paredes hacia habitaciones que no se ven. */ sinCruzar?: boolean } = {}): Pick<Mueble, 'x' | 'y' | 'rot'> {
  const suya = op.sinCruzar ? estanciaEn(m, p.estancias) : undefined; let e: Estancia | undefined = estanciaEn(q, p.estancias); const tras = !!suya && e?.id !== suya.id && hayParedEntre(m, q, p.paredes); if (tras) e = undefined;
  if (!e && !tras && deExterior(m)) return { ...cercaDeCasa(p, q), rot: m.rot };
  if (!e) {
    // El dedo ha salido de la casa: cuenta el punto más cercano de una habitación.
    const cerca = tras ? suya : masCercana(p, q); if (!cerca) return { ...cercaDeCasa(p, q), rot: m.rot };
    const r = cerca.puntos.map((a, i) => proyectar(q, a, cerca.puntos[(i + 1) % cerca.puntos.length])).sort((a, b) => a.d - b.d)[0], c = { ...m, ...encajarEn(p, m, r.punto, cerca) };
    // En una esquina, empujar desde los lados no basta: se acerca al centro hasta que entra. Si no cabe en esa habitación, se queda donde estaba.
    const pol = interior(cerca, p).puntos, o = centroide(pol); for (let k = 0; k <= 20; k++) { const n = { ...c, x: c.x + ((o.x - c.x) * k) / 20, y: c.y + ((o.y - c.y) * k) / 20 }; if (cabeEn(n, pol)) return { x: n.x, y: n.y, rot: n.rot }; }
    return estanciaEn(m, p.estancias) ? { x: m.x, y: m.y, rot: m.rot } : { x: o.x, y: o.y, rot: m.rot };
  }
  return encajarEn(p, m, q, e);
}
function encajarEn(p: Proyecto, m: Mueble, q: Punto, e: Estancia): Pick<Mueble, 'x' | 'y' | 'rot'> {
  const f = ficha(m.tipo), ls = tramos(interior(e, p), p), cerca = ls.map((s) => ({ s, r: proyectar(q, s.a, s.b) })).sort((a, b) => a.r.d - b.r.d)[0];
  if (f.pared && cerca && (cerca.r.d < m.fondo / 2 + 0.3 || f.libre)) {
    const { s, r } = cerca, w = Math.min(m.ancho / 2, s.L / 2), t = Math.min(s.L - w, Math.max(w, r.t * s.L));
    return { ...en(s, t, m.fondo / 2 + 0.01), rot: s.rot };
  }
  // Se empuja hacia dentro lo que sobresalga.
  const c = { ...m, x: q.x, y: q.y };
  for (let k = 0; k < 6; k++) { let movido = false; for (const s of ls) { const fuera = Math.min(...rectangulo(c).map((v) => (v.x - s.a.x) * s.n.x + (v.y - s.a.y) * s.n.y)), r = proyectar(c, s.a, s.b); if (fuera < -0.001 && r.t > 0 && r.t < 1 && r.d < Math.hypot(m.ancho, m.fondo) / 2) { c.x -= s.n.x * fuera; c.y -= s.n.y * fuera; movido = true; } } if (!movido) break; }
  return { x: c.x, y: c.y, rot: m.rot };
}

/** Comprueba que se puede pasar y abrir puertas. Son recomendaciones, no norma. */
export function revisarDiseno(p: Proyecto): Aviso[] {
  const r: Aviso[] = [], solidos = p.muebles.filter((m) => !ficha(m.tipo).libre && !FIJOS.includes(m.tipo)), fuente = COMODIDAD.fuentes[0];
  const nom = (m: Mueble) => ficha(m.tipo).nombre.toLowerCase(), el = (m: Mueble) => ({ col: 'muebles' as const, id: m.id });
  for (const m of mueblesFuera(p)) r.push({ id: `fuera-${m.id}`, nivel: 'aviso', texto: `${ficha(m.tipo).nombre}: está fuera de las habitaciones.`, consejo: 'En Diseño, pulsa «Meter dentro».', elemento: el(m) });
  solidos.forEach((a, i) => solidos.slice(i + 1).forEach((b) => {
    const mesaSilla = [a.tipo, b.tipo].some((t) => t === 'silla' || t === 'taburete') && [a.tipo, b.tipo].some((t) => ['mesa', 'mesa-redonda', 'escritorio'].includes(t));
    if (!mesaSilla && sePisan(cajaDe(a), cajaDe(b), 0.03)) r.push({ id: `pisa-${a.id}-${b.id}`, nivel: 'aviso', texto: `Se pisan: ${nom(a)} y ${nom(b)}.`, consejo: 'Separa uno de los dos.', elemento: el(a) });
  }));
  for (const e of p.estancias) for (const s of tramos(e, p)) for (const [i, f] of s.puertas) {
    const z = { ...en(s, (i + f) / 2, 0.36), ancho: f - i, fondo: 0.7, rot: s.rot }, m = solidos.find((x) => estanciaEn(x, p.estancias)?.id === e.id && sePisan(z, cajaDe(x), 0.03));
    if (m) r.push({ id: `puerta-${m.id}-${i}`, nivel: 'aviso', texto: `${ficha(m.tipo).nombre} estorba a una puerta de ${e.nombre}.`, consejo: 'Muévelo para poder abrir y pasar.', elemento: el(m) });
  }
  for (const m of solidos.filter((x) => ['armario', 'cocina', 'frigorifico', 'lavavajillas', 'inodoro', 'lavabo'].includes(x.tipo))) {
    const min = m.tipo === 'armario' ? 0.6 : 0.5, z = frente(m, min), tapa = solidos.find((x) => x !== m && !['silla', 'taburete'].includes(x.tipo) && sePisan(z, cajaDe(x), 0.03));
    if (tapa) r.push({ id: `frente-${m.id}`, nivel: 'aviso', texto: `Hay poco sitio delante de ${nom(m)}: lo tapa ${nom(tapa)}.`, consejo: 'Delante de armarios y puertas se recomiendan unos 90 cm.', fuente, elemento: el(m) });
  }
  return r;
}
