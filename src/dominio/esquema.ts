/**
 * La instalación como una red de piezas numeradas: E1, E2… en electricidad y F1, F2… en fontanería.
 * De aquí salen el dibujo, las distancias, las fichas y los metros de la lista de materiales.
 * Lo que no está en el plano (cajas, por dónde va el cable) se supone y se marca como supuesto.
 */
import { ELECTRICOS, NOMBRE_RED } from './catalogo';
import { COMERCIALES, calcularCaudal, calcularDesague, enExtremo } from './fontaneria';
import { dist, distPoligono, estanciaEn, hayParedEntre, proyectar, rectangulo } from './geometria';
import { APARATOS, DATOS_CIRCUITO, VOLUMEN2_M } from './normativa';
import { SUPUESTOS_OBRA } from './referencias';
import { CIRCUITOS, REDES, type CodigoCircuito, type Electrico, type Mueble, type Proyecto, type Punto, type Red, type Tuberia } from './tipos';

export type Sistema = 'E' | 'F';
export interface P3 { x: number; y: number; /** Altura desde el suelo. */ z: number }
export type Clase = 'cuadro' | 'caja' | 'mecanismo' | 'luz' | 'llave' | 'termo' | 'aparato' | 'bajante' | 'te' | 'codo' | 'manguito' | 'extremo';
export interface Pieza {
  id: string; cod: string; sistema: Sistema; clase: Clase; nombre: string; pos: P3; salaId: string | null; sala: string;
  /** No está dibujada en el plano: la app la coloca donde parece lógico. */
  supuesta: boolean;
  e?: Electrico; m?: Mueble; red?: Red; material?: Tuberia['material']; diametros?: number[]; angulo?: number;
}
export type Uso = 'fase' | 'neutro' | 'tierra' | 'retorno' | 'viajero';
export interface Conducto { circuito: CodigoCircuito; seccion: number; /** Diámetro exterior del corrugado, en mm. */ tubo: number; hilos: { uso: Uso; n: number }[]; puntos: P3[] }
export interface Tramo {
  id: string; sistema: Sistema; /** Ids de las piezas de cada extremo. */ a: string; b: string; puntos: P3[]; /** En metros, sin margen. */ largo: number; /** Parte que va en vertical por la pared. */ vertical: number;
  conductos?: Conducto[];
  agua?: { red: Red; material: Tuberia['material']; diametro: number; interior: number | null; espesor: number | null; altura: number; pendiente: number; /** Diámetro dibujado, si se ha subido por dar servicio a varios aparatos. */ dibujado: number | null; sirve: string[] };
}
export interface Esquema { piezas: Pieza[]; tramos: Tramo[]; /** Puntos que no se pueden conectar y por qué. */ faltan: string[] }

export const hilosDe = (c: Conducto) => c.hilos.reduce((s, h) => s + h.n, 0);
export const cablesDe = (t: Tramo) => (t.conductos ?? []).reduce((s, c) => s + hilosDe(c), 0);
export const NOMBRE_HILO: Record<Uso, string> = { fase: 'fase (negro, marrón o gris)', neutro: 'neutro (azul)', tierra: 'tierra (verde y amarillo)', retorno: 'vuelta a la luz (negro, marrón o gris)', viajero: 'puente entre conmutadores (negro, marrón o gris)' };

const entre = (a: Punto, b: Punto) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const largoDe = (ps: P3[]) => ps.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - ps[i].x, q.y - ps[i].y, q.z - ps[i].z), 0);
const verticalDe = (ps: P3[]) => ps.slice(1).reduce((s, q, i) => s + (entre(q, ps[i]) < 1e-6 ? Math.abs(q.z - ps[i].z) : 0), 0);
const sinRepetir = (ps: P3[]) => ps.filter((q, i) => !i || Math.hypot(q.x - ps[i - 1].x, q.y - ps[i - 1].y, q.z - ps[i - 1].z) > 1e-6);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Las cajas van arriba, por encima de los interruptores. */
export const CAJA_BAJO_TECHO = 0.3;
/** Criterio propio, no una norma: con más puntos, las cajas se llenan de empalmes. */
const MAX_POR_CAJA = 9;
const POTENCIA: { uso: Uso; n: number }[] = [{ uso: 'fase', n: 1 }, { uso: 'neutro', n: 1 }, { uso: 'tierra', n: 1 }];
const hilosHasta = (e: Electrico, conInterruptor: boolean): { uso: Uso; n: number }[] =>
  e.tipo === 'interruptor' ? [{ uso: 'fase', n: 1 }, { uso: 'retorno', n: 1 }]
    : e.tipo === 'conmutador' ? [{ uso: 'fase', n: 1 }, { uso: 'viajero', n: 2 }]
      : e.tipo === 'luz' && conInterruptor ? [{ uso: 'retorno', n: 1 }, { uso: 'neutro', n: 1 }, { uso: 'tierra', n: 1 }] : POTENCIA;

/** Habitación de un punto. Los mecanismos están en la pared, así que a veces caen justo en el borde. */
function salaDe(p: Proyecto, q: Punto) {
  const s = estanciaEn(q, p.estancias); if (s) return s;
  const c = p.estancias.map((e) => ({ e, d: distPoligono(q, e.puntos) })).sort((a, b) => a.d - b.d)[0];
  return c && c.d < 0.3 ? c.e : undefined;
}
const conSala = (p: Proyecto, q: Punto) => { const s = salaDe(p, q); return { salaId: s?.id ?? null, sala: s?.nombre ?? 'Sin habitación' }; };

interface Nudo { id: string; x: number; y: number; z: number; hijos: Electrico[]; circuitos: Set<CodigoCircuito> }

function electricidad(p: Proyecto): Esquema {
  const H = p.vivienda.alturaTecho, piezas: Pieza[] = [], tramos: Tramo[] = [], faltan: string[] = [];
  const cuadro = p.electricos.find((e) => e.tipo === 'cuadro'), circuito = (e: Electrico): CodigoCircuito | null => e.circuito ?? (e.tipo === 'interruptor' || e.tipo === 'conmutador' ? 'C1' : null);
  const puntos = p.electricos.filter((e) => e.tipo !== 'cuadro' && e.tipo !== 'caja'), cajas = p.electricos.filter((e) => e.tipo === 'caja');
  const clave = (q: Punto) => salaDe(p, q)?.id ?? '', claves = [...p.estancias.map((e) => e.id), ''], nudos: Nudo[] = [], sueltos: Electrico[] = [];
  const pieza = (e: Electrico): Pieza => ({ id: e.id, cod: '', sistema: 'E', clase: e.tipo === 'cuadro' ? 'cuadro' : e.tipo === 'caja' ? 'caja' : e.tipo === 'luz' ? 'luz' : 'mecanismo', nombre: e.tipo === 'caja' ? 'Caja de derivación' : ELECTRICOS[e.tipo].nombre, pos: { x: e.x, y: e.y, z: Math.min(H, e.altura) }, ...conSala(p, e), supuesta: false, e });

  const mojado = (q: Punto) => p.muebles.some((m) => (m.tipo === 'ducha' || m.tipo === 'banera') && distPoligono(q, rectangulo(m)) < VOLUMEN2_M && !hayParedEntre(q, m, p.paredes));
  for (const s of claves) {
    const suyos = puntos.filter((e) => clave(e) === s), red = suyos.filter((e) => circuito(e) && circuito(e) !== 'C3'), propias = cajas.filter((e) => clave(e) === s);
    if (!cuadro) { piezas.push(...propias.map(pieza)); continue; }
    if (!propias.length && red.length < 2) { sueltos.push(...red); continue; }
    if (propias.length) {
      const ns = propias.map((e): Nudo => ({ id: e.id, x: e.x, y: e.y, z: Math.min(H, e.altura), hijos: [], circuitos: new Set() }));
      for (const e of red) [...ns].sort((a, b) => entre(a, e) - entre(b, e))[0].hijos.push(e);
      nudos.push(...ns);
    } else {
      // Encima de un interruptor si lo hay; si no, de otro mecanismo. En el baño, lejos de la ducha.
      const orden = (e: Electrico) => (mojado(e) ? 10 : 0) + (e.tipo === 'interruptor' || e.tipo === 'conmutador' ? 0 : e.tipo === 'luz' ? 2 : 1), e = [...red].sort((a, b) => orden(a) - orden(b) || entre(a, cuadro) - entre(b, cuadro))[0];
      // En una habitación con muchos puntos, los enchufes se reparten en varias cajas. Las luces siguen con sus interruptores.
      const fuerza = red.filter((q) => circuito(q) !== 'C1'), sitios = [e], n = red.length > MAX_POR_CAJA ? Math.ceil(fuerza.length / (MAX_POR_CAJA - 2)) + (red.length > fuerza.length ? 0 : -1) : 0, lejos = (q: Electrico) => Math.min(...sitios.map((z) => entre(z, q)));
      for (let k = 0; k < n; k++) { const q = fuerza.filter((z) => !mojado(z)).sort((a, b) => lejos(b) - lejos(a))[0]; if (q && lejos(q) > 1) sitios.push(q); }
      const ns = sitios.map((q, k): Nudo => ({ id: `caja-${s || 'suelta'}${k ? `-${k + 1}` : ''}`, x: q.x, y: q.y, z: Math.max(0, H - CAJA_BAJO_TECHO), hijos: k ? [] : red.filter((z) => circuito(z) === 'C1'), circuitos: new Set() }));
      for (const q of fuerza) [...ns].sort((a, b) => entre(a, q) - entre(b, q))[0].hijos.push(q);
      nudos.push(...ns.filter((z) => z.hijos.length));
    }
  }
  if (!cuadro) { if (puntos.length) faltan.push('Coloca el cuadro eléctrico en el plano: sin él no se sabe de dónde sale cada cable.'); }
  else {
    const raiz: Nudo = { id: cuadro.id, x: cuadro.x, y: cuadro.y, z: cuadro.altura, hijos: [], circuitos: new Set() };
    for (const e of sueltos) [raiz, ...nudos].sort((a, b) => entre(a, e) - entre(b, e))[0].hijos.push(e);
    // La cocina y el horno van solos desde el cuadro, sin empalmes.
    raiz.hijos.push(...puntos.filter((e) => circuito(e) === 'C3'));
    for (const n of nudos) for (const e of n.hijos) n.circuitos.add(circuito(e)!);
    // Cada caja se alimenta de una cercana que ya tenga corriente, sin alejarse demasiado del cuadro: así el cable no da rodeos.
    const padre = new Map<Nudo, Nudo>(), lejania = new Map([[raiz, 0]]), dentro = [raiz], resto = nudos.filter((n) => n.hijos.length);
    while (resto.length) {
      let mejor: [Nudo, Nudo, number] | undefined; for (const a of dentro) for (const b of resto) { const d = entre(a, b) + 0.6 * lejania.get(a)!; if (!mejor || d < mejor[2] - 1e-9) mejor = [a, b, d]; }
      const [a, b] = mejor!; padre.set(b, a); lejania.set(b, lejania.get(a)! + entre(a, b)); dentro.push(b); resto.splice(resto.indexOf(b), 1);
    }
    for (const n of dentro.slice(1).reverse()) for (const c of n.circuitos) padre.get(n)!.circuitos.add(c);

    const datos = (c: CodigoCircuito) => ({ seccion: p.circuitos.find((x) => x.codigo === c)?.seccion ?? DATOS_CIRCUITO[c].seccion, tubo: DATOS_CIRCUITO[c].tubo });
    const via = (a: P3, b: P3, techo: number): P3[] => (entre(a, b) < 0.02 ? [a, { ...b, x: a.x, y: a.y }] : sinRepetir([a, { ...a, z: techo }, { x: b.x, y: a.y, z: techo }, { ...b, z: techo }, b]));
    const pon = (a: P3 & { id: string }, b: P3 & { id: string }, cs: { c: CodigoCircuito; hilos: Conducto['hilos'] }[]) => {
      const q = ({ x, y, z }: P3): P3 => ({ x, y, z }), ps = via(q(a), q(b), H); if (!cs.length) return;
      // Cada circuito va en su tubo. En el dibujo se separan un poco para poder distinguirlos.
      const conductos = cs.map(({ c, hilos }): Conducto => { const k = CIRCUITOS.indexOf(c); return { circuito: c, ...datos(c), hilos, puntos: via(q(a), q(b), H - 0.03 - k * 0.035) }; });
      tramos.push({ id: `${a.id}>${b.id}`, sistema: 'E', a: a.id, b: b.id, puntos: ps, largo: largoDe(ps), vertical: verticalDe(ps), conductos });
    };
    for (const n of dentro) {
      if (padre.has(n)) pon(padre.get(n)!, n, CIRCUITOS.filter((c) => n.circuitos.has(c)).map((c) => ({ c, hilos: POTENCIA })));
      const manda = n.hijos.some((e) => e.tipo === 'interruptor' || e.tipo === 'conmutador');
      for (const e of n.hijos) pon(n, { id: e.id, x: e.x, y: e.y, z: Math.min(H, e.altura) }, [{ c: circuito(e)!, hilos: hilosHasta(e, manda) }]);
      if (n !== raiz && !p.electricos.some((e) => e.id === n.id)) piezas.push({ id: n.id, cod: '', sistema: 'E', clase: 'caja', nombre: 'Caja de derivación', pos: { x: n.x, y: n.y, z: n.z }, ...conSala(p, n), supuesta: true });
    }
    for (const e of cajas) piezas.push(pieza(e));
    piezas.push(...p.electricos.filter((e) => e.tipo === 'cuadro').map(pieza));
  }
  const sin = puntos.filter((e) => !circuito(e)).length; if (sin) faltan.push(`${sin === 1 ? 'Hay 1 punto' : `Hay ${sin} puntos`} sin circuito: asígnalo en el plano para saber por dónde va su cable.`);
  piezas.push(...puntos.map(pieza));
  // El cuadro primero; después, habitación por habitación: caja, interruptores, luces y enchufes.
  const clases = (x: Pieza) => (x.clase === 'cuadro' ? -1 : x.clase === 'caja' ? 0 : x.e?.tipo === 'interruptor' || x.e?.tipo === 'conmutador' ? 1 : x.clase === 'luz' ? 2 : 3), sala = (x: Pieza) => (x.clase === 'cuadro' ? -1 : x.salaId ? p.estancias.findIndex((e) => e.id === x.salaId) : 999);
  piezas.sort((a, b) => sala(a) - sala(b) || clases(a) - clases(b)); piezas.forEach((x, i) => { x.cod = `E${i + 1}`; });
  return { piezas, tramos, faltan };
}

const GRIFOS: Record<string, string> = { lavabo: 'Grifo de lavabo', bide: 'Grifo de bidé', ducha: 'Grifo de ducha', banera: 'Grifo de bañera', inodoro: 'Inodoro: toma de la cisterna', fregadero: 'Grifo de fregadero', lavavajillas: 'Toma de lavavajillas', lavadora: 'Toma de lavadora' };
/** Puntos del plano a menos de esta distancia son el mismo nudo. */
const JUNTO = 0.04;
const ang = (a: Punto, b: Punto, c: Punto) => { const g = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)) * (180 / Math.PI); return Math.min(g, 360 - g); };

function fontaneria(p: Proyecto): Esquema {
  const tramos: Tramo[] = [], faltan: string[] = [], uniones: Pieza[] = [], finales = new Map<string, Pieza>(), TOMA = SUPUESTOS_OBRA.tomaAguaM;
  const clase = (m: Mueble): Clase => (m.tipo === 'llave' || m.tipo === 'termo' || m.tipo === 'bajante' ? m.tipo : 'aparato');
  const NOMBRES: Partial<Record<Clase, string>> = { llave: 'Llave de paso general', termo: 'Termo', bajante: 'Bajante' };
  const final = (m: Mueble, q: Punto, agua: boolean) => { const ya = finales.get(m.id); if (ya) { if (agua && !ya.pos.z) ya.pos = { ...q, z: TOMA }; return ya; } const x: Pieza = { id: m.id, cod: '', sistema: 'F', clase: clase(m), nombre: NOMBRES[clase(m)] ?? GRIFOS[m.tipo] ?? m.tipo, pos: { x: q.x, y: q.y, z: agua ? TOMA : 0 }, ...conSala(p, m), supuesta: false, m }; finales.set(m.id, x); return x; };
  const calientes = p.muebles.filter((m) => APARATOS[m.tipo]?.caliente), llega = new Map<Tuberia, (Mueble | undefined)[]>(), extremos = (t: Tuberia) => llega.get(t)!;
  for (const red of REDES) {
    const fs = p.tuberias.filter((t) => t.red === red).flatMap((t) => [t.puntos[0], t.puntos[t.puntos.length - 1]].map((q, i) => ({ t, i, q, op: enExtremo(q, red, p) }))), mio = fs.map((f) => f.op[0] as Mueble | undefined);
    // Un termo encima de la lavadora: si uno se queda sin tubo y el otro tiene dos, se reparten.
    for (const m of p.muebles.filter((x) => APARATOS[x.tipo]?.[red])) if (!mio.includes(m)) {
      const k = fs.map((f, n) => ({ n, op: f.op, coste: dist(m, f.q) - 2 * dist(mio[n] ?? m, f.q) })).filter((f) => f.op.includes(m) && mio.filter((x) => x === mio[f.n]).length > 1).sort((a, b) => a.coste - b.coste)[0];
      if (k) mio[k.n] = m;
    }
    // Un aparato tiene una sola toma de cada red: los demás extremos cercanos son empalmes.
    for (const m of new Set(mio)) if (m && m.tipo in APARATOS) { const suyos = fs.map((f, n) => ({ q: f.q, n })).filter((f) => mio[f.n] === m).sort((a, b) => dist(a.q, m) - dist(b.q, m)); for (const f of suyos) if (dist(f.q, suyos[0].q) >= JUNTO) mio[f.n] = undefined; }
    fs.forEach((f, n) => { llega.set(f.t, Object.assign(llega.get(f.t) ?? [], { [f.i]: mio[n] })); });
  }

  const grupos = new Map<string, Tuberia[]>();
  for (const red of REDES) for (const t of p.tuberias) if (t.red === red && t.puntos.length > 1) { const k = `${red}|${t.material}|${t.altura.toFixed(2)}`; grupos.set(k, [...(grupos.get(k) ?? []), t]); }
  for (const [k, ts] of grupos) {
    const { red, material, altura } = ts[0], arriba = altura > 1.5, agua = red !== 'desague';
    const ns: Punto[] = [], nudo = (q: Punto) => { const i = ns.findIndex((n) => dist(n, q) < JUNTO); return i >= 0 ? i : ns.push({ x: q.x, y: q.y }) - 1; }, rutas = ts.map((t) => t.puntos.map(nudo));
    // Los tubos que van juntos por el mismo sitio son uno solo hasta que se separan en una te.
    const lados = new Map<string, { i: number; j: number; ts: Set<Tuberia> }>(), une = (a: number, b: number, t: Tuberia) => { if (a === b) return; const [i, j] = a < b ? [a, b] : [b, a], q = `${i}-${j}`, l = lados.get(q) ?? { i, j, ts: new Set<Tuberia>() }; l.ts.add(t); lados.set(q, l); };
    rutas.forEach((r, n) => r.slice(1).forEach((b, i) => { const a = r[i], por = ns.map((q, x) => ({ x, r: proyectar(q, ns[a], ns[b]) })).filter((o) => o.x !== a && o.x !== b && o.r.d < JUNTO && o.r.t > 0 && o.r.t < 1).sort((m, o) => m.r.t - o.r.t).map((o) => o.x); [a, ...por, b].reduce((x, y) => { une(x, y, ts[n]); return y; }); }));
    const diam = (s: Set<Tuberia>) => {
      const l = [...s], mayor = Math.max(...l.map((t) => t.diametro)); if (l.length < 2) return mayor;
      const ms = [...new Set(l.flatMap(extremos))].filter((m): m is Mueble => !!m), tipos = ms.filter((m) => m.tipo in APARATOS).map((m) => m.tipo);
      if (red === 'desague') return Math.max(mayor, calcularDesague(tipos, Math.min(...l.map((t) => t.pendiente)), 1).diametro ?? 0);
      // El tubo del termo lleva también el agua que luego sale caliente.
      const con = red === 'fria' && ms.some((m) => m.tipo === 'termo') ? [...new Set([...tipos, ...calientes.map((m) => m.tipo)])] : tipos;
      return Math.max(mayor, calcularCaudal(con, red, material === 'cobre' ? 'cobre' : 'PEX', 1.5).comercial ?? 0);
    };
    const vecinos = ns.map(() => [] as { a: number; d: number; ts: Set<Tuberia> }[]); for (const l of lados.values()) { const d = diam(l.ts); vecinos[l.i].push({ a: l.j, d, ts: l.ts }); vecinos[l.j].push({ a: l.i, d, ts: l.ts }); }
    const acaba = ns.map((): { m?: Mueble; d: number; t: Tuberia }[] => []); ts.forEach((t, n) => [rutas[n][0], rutas[n][rutas[n].length - 1]].forEach((x, i) => { const m = extremos(t)[i]; const ya = acaba[x].find((o) => o.m === m); if (ya) ya.d = Math.max(ya.d, t.diametro); else acaba[x].push({ m, d: t.diametro, t }); }));
    const datos = (d: number, s: Set<Tuberia>): Tramo['agua'] => { const l = [...s], dib = Math.max(...l.map((t) => t.diametro)), int = (COMERCIALES[material] as readonly (readonly [number, number])[]).find(([e]) => e === d)?.[1] ?? null; return { red, material, diametro: d, interior: int, espesor: int === null ? null : r2((d - int) / 2), altura, pendiente: Math.max(...l.map((t) => t.pendiente)), dibujado: dib === d ? null : dib, sirve: [...new Set(l.flatMap(extremos).filter((m): m is Mueble => !!m && (m.tipo in APARATOS || m.tipo === 'termo')).map((m) => m.id))] }; };

    const quien = new Map<number, string>();
    ns.forEach((q, i) => {
      const v = vecinos[i], fin = acaba[i], sube = arriba && fin.some((o) => o.m), giro = v.length === 2 ? ang(ns[v[0].a], q, ns[v[1].a]) : 0, id = `${k}|${q.x.toFixed(2)},${q.y.toFixed(2)}`, n = v.length + (sube ? 1 : 0);
      const pon = (c: Clase, nombre: string, x: Partial<Pieza> = {}) => { uniones.push({ id, cod: '', sistema: 'F', clase: c, nombre, pos: { ...q, z: altura }, ...conSala(p, q), supuesta: false, red, material, diametros: [...new Set([...v.map((o) => o.d), ...(sube ? fin.flatMap((o) => (o.m ? [o.d] : [])) : [])])].sort((a, b) => b - a), ...x }); quien.set(i, id); };
      const con = fin.find((o) => o.m);
      if (!arriba && con && (v.length < 2 || !(con.m!.tipo in APARATOS))) { final(con.m!, q, agua); quien.set(i, con.m!.id); return; }
      // El aparato desagua en medio de un tubo por el que ya vienen otros.
      if (!arriba && con) { final(con.m!, q, agua); pon('te', red === 'desague' ? 'Derivación de desagüe' : 'Te'); tramos.push({ id: `${id}>${con.m!.id}`, sistema: 'F', a: id, b: con.m!.id, puntos: [{ ...q, z: altura }, { ...q, z: agua ? TOMA : 0 }], largo: Math.abs((agua ? TOMA : 0) - altura), vertical: Math.abs((agua ? TOMA : 0) - altura), agua: datos(con.d, new Set([con.t])) }); return; }
      if (n >= 3) pon('te', red === 'desague' ? 'Derivación de desagüe' : n > 3 ? 'Doble te' : 'Te');
      else if (n === 2 && (sube || giro > 20)) pon('codo', 'Codo', { angulo: sube ? 90 : Math.round(giro) });
      else if (n === 2 && v[0].d !== v[1].d) pon('manguito', 'Manguito reductor');
      else if (n === 1 && !sube) pon('extremo', 'Final de tubo sin conectar');
      if (!sube) return;
      for (const o of fin) if (o.m) { final(o.m, q, agua); const ps = [{ ...q, z: altura }, { ...q, z: TOMA }]; tramos.push({ id: `${id}>${o.m.id}`, sistema: 'F', a: id, b: o.m.id, puntos: ps, largo: altura - TOMA, vertical: altura - TOMA, agua: datos(Math.max(o.d, v.length === 1 ? v[0].d : 0), v.length === 1 ? v[0].ts : new Set([o.t])) }); }
    });
    // De pieza a pieza, saltando los puntos del dibujo donde el tubo sigue recto.
    const hechos = new Set<string>();
    for (const i of quien.keys()) for (const s of vecinos[i]) {
      let ant = i, cur = s.a, l = dist(ns[i], ns[cur]); const ps = [ns[i], ns[cur]], marca = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`); if (hechos.has(marca(ant, cur))) continue; hechos.add(marca(ant, cur));
      while (!quien.has(cur)) { const sig = vecinos[cur].find((o) => o.a !== ant); if (!sig) break; hechos.add(marca(cur, sig.a)); l += dist(ns[cur], ns[sig.a]); ps.push(ns[sig.a]); ant = cur; cur = sig.a; }
      const b = quien.get(cur); if (b) tramos.push({ id: `${quien.get(i)}>${b}>${s.a}`, sistema: 'F', a: quien.get(i)!, b, puntos: ps.map((q) => ({ ...q, z: altura })), largo: l, vertical: 0, agua: datos(s.d, s.ts) });
    }
  }
  const unidos = new Set(tramos.flatMap((t) => [`${t.a}|${t.agua!.red}`, `${t.b}|${t.agua!.red}`]));
  for (const m of p.muebles.filter((x) => x.tipo in APARATOS)) {
    const x = finales.get(m.id) ?? final(m, m, true), sin = REDES.filter((red) => APARATOS[m.tipo][red] && !unidos.has(`${m.id}|${red}`));
    if (sin.length) faltan.push(`${x.nombre} (${x.sala}): falta dibujar ${sin.map((red) => NOMBRE_RED[red].toLowerCase()).join(' y ')}.`);
  }
  const C = ['llave', 'termo', 'aparato', 'bajante', 'te', 'codo', 'manguito', 'extremo'], sala = (x: Pieza) => (x.salaId ? p.estancias.findIndex((e) => e.id === x.salaId) : 999);
  const piezas = [...finales.values(), ...uniones].sort((a, b) => C.indexOf(a.clase) - C.indexOf(b.clase) || sala(a) - sala(b)); piezas.forEach((x, i) => { x.cod = `F${i + 1}`; });
  return { piezas, tramos, faltan };
}

export const esquemaDe = (p: Proyecto, s: Sistema): Esquema => (s === 'E' ? electricidad(p) : fontaneria(p));

/** Tramos que tocan una pieza, con la pieza del otro lado. */
export const vecinosDe = (x: Esquema, id: string) => x.tramos.flatMap((t) => (t.a === id || t.b === id ? [{ t, otra: x.piezas.find((q) => q.id === (t.a === id ? t.b : t.a))!, entra: t.b === id }] : []));
/** Luces que enciende un interruptor, o interruptores de una luz: los de la misma caja. Es un supuesto. */
export function mandosDe(x: Esquema, q: Pieza): Pieza[] {
  const caja = x.tramos.find((t) => t.sistema === 'E' && t.b === q.id)?.a, mios = caja ? x.tramos.filter((t) => t.a === caja).map((t) => x.piezas.find((z) => z.id === t.b)!) : [], manda = (z: Pieza) => z.e?.tipo === 'interruptor' || z.e?.tipo === 'conmutador';
  return q.clase === 'luz' ? mios.filter(manda) : manda(q) ? mios.filter((z) => z.clase === 'luz') : [];
}
/** Metros por el recorrido dibujado entre dos piezas, si están unidas. */
export function recorrido(x: Esquema, a: string, b: string): number | null {
  const d = new Map([[a, 0]]), hecho = new Set<string>();
  for (;;) { const s = [...d].filter(([k]) => !hecho.has(k)).sort((m, n) => m[1] - n[1])[0]; if (!s) return null; if (s[0] === b) return s[1]; hecho.add(s[0]); for (const { t, otra } of vecinosDe(x, s[0])) { const n = s[1] + t.largo; if (n < (d.get(otra.id) ?? Infinity)) d.set(otra.id, n); } }
}
export const enRecta = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** «85 cm» o «2,35 m». */
export const medida = (m: number) => (m < 0.995 ? `${Math.round(m * 100)} cm` : `${m.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`);
