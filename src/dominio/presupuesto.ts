/** Presupuesto, compras y exportación. Precios sin IVA, siempre editables. */
import { puntosDe } from './electricidad';
import { huecosFinales, materialesObra, metrosTubo, type LineaMaterial } from './materiales';
import { cocinasDe, dist, mediciones, redondear } from './geometria';
import { NOMBRE_GREMIO } from './catalogo';
import { GREMIOS, nuevoId, type Compra, type Gremio, type Oferta, type Partida, type Proyecto } from './tipos';

const CYPE = 'CYPE 2026, vía observatorio construiaapp.com';
const PROPIO = 'Estimación propia sin contrastar: pide precio';

interface Plantilla { clave: string; gremio: Gremio; nombre: string; unidad: string; material: number; manoObra: number; origen: string; cantidad: (p: Proyecto, m: ReturnType<typeof resumen>) => number }

function resumen(p: Proyecto) {
  const ms = mediciones(p);
  const suma = (f: (m: (typeof ms)[number]) => number, tipos?: string[]) => ms.filter((m) => !tipos || tipos.includes(m.tipo)).reduce((s, m) => s + f(m), 0);
  const paredes = (estado: string) => p.paredes.filter((w) => w.estado === estado).reduce((s, w) => s + dist(w.a, w.b) * w.altura, 0);
  return {
    suelo: suma((m) => m.suelo), sueloBano: suma((m) => m.suelo, ['bano']), sueloSeco: suma((m) => m.suelo, ['salon', 'dormitorio', 'pasillo', 'vestibulo', 'cocina', 'otro']),
    paredBano: suma((m) => m.pared, ['bano']), paredSeca: suma((m) => m.pared, ['salon', 'dormitorio', 'pasillo', 'vestibulo', 'cocina', 'otro']),
    demoler: paredes('demoler'), nuevas: paredes('nuevo'), banos: p.estancias.filter((e) => e.tipo === 'bano').length,
    cocinas: cocinasDe(p).length,
  };
}
const tiene = (p: Proyecto, a: Proyecto['alcance'][number]) => p.alcance.includes(a);
const muebles = (p: Proyecto, ...t: string[]) => p.muebles.filter((m) => t.includes(m.tipo));
const mecanismos = (p: Proyecto, ...t: string[]) => p.electricos.filter((e) => t.includes(e.tipo)).length;

const PLANTILLAS: Plantilla[] = [
  { clave: 'dem-tabique', gremio: 'demolicion', nombre: 'Demolición de tabique', unidad: 'm²', material: 0.13, manoObra: 6.34, origen: CYPE, cantidad: (_p, m) => m.demoler },
  { clave: 'dem-alicatado', gremio: 'demolicion', nombre: 'Retirada de alicatado del baño', unidad: 'm²', material: 0.24, manoObra: 12.06, origen: CYPE, cantidad: (p, m) => (tiene(p, 'bano') ? m.paredBano : 0) },
  { clave: 'dem-escombro', gremio: 'demolicion', nombre: 'Contenedor y gestión de escombros', unidad: 'ud', material: 250, manoObra: 0, origen: PROPIO, cantidad: (p) => (tiene(p, 'demolicion') || tiene(p, 'bano') ? 1 : 0) },
  { clave: 'alb-tabique', gremio: 'albanileria', nombre: 'Tabique nuevo de placa de yeso', unidad: 'm²', material: 20, manoObra: 20, origen: PROPIO, cantidad: (_p, m) => m.nuevas },
  { clave: 'alb-imper', gremio: 'albanileria', nombre: 'Impermeabilización de zona húmeda', unidad: 'm²', material: 14, manoObra: 14, origen: PROPIO, cantidad: (p, m) => (tiene(p, 'bano') ? m.sueloBano + 6 * m.banos : 0) },
  { clave: 'alb-alicatado', gremio: 'albanileria', nombre: 'Alicatado de baño', unidad: 'm²', material: 17.35, manoObra: 18.14, origen: CYPE, cantidad: (p, m) => (tiene(p, 'bano') ? m.paredBano : 0) },
  { clave: 'alb-solado', gremio: 'albanileria', nombre: 'Suelo de gres en baño', unidad: 'm²', material: 40.17, manoObra: 18.17, origen: CYPE, cantidad: (p, m) => (tiene(p, 'bano') ? m.sueloBano : 0) },
  { clave: 'ele-circuitos', gremio: 'electricidad', nombre: 'Circuitos empotrados', unidad: 'm', material: 1.9, manoObra: 3.48, origen: CYPE, cantidad: (p) => (tiene(p, 'electricidad') ? metrosTubo(p) : 0) },
  { clave: 'ele-enchufes', gremio: 'electricidad', nombre: 'Bases de enchufe', unidad: 'ud', material: 10.44, manoObra: 5.21, origen: CYPE, cantidad: (p) => (tiene(p, 'electricidad') ? mecanismos(p, 'enchufe', 'toma25') : 0) },
  { clave: 'ele-luces', gremio: 'electricidad', nombre: 'Punto de luz con interruptor', unidad: 'ud', material: 14, manoObra: 18, origen: PROPIO, cantidad: (p) => (tiene(p, 'electricidad') ? puntosDe(p, 'C1').length : 0) },
  { clave: 'ele-cuadro', gremio: 'electricidad', nombre: 'Cuadro con protecciones y certificado de instalador', unidad: 'ud', material: 260, manoObra: 380, origen: PROPIO, cantidad: (p) => (tiene(p, 'electricidad') ? 1 : 0) },
  { clave: 'fon-bano', gremio: 'fontaneria', nombre: 'Red de agua de baño en PEX', unidad: 'ud', material: 241.54, manoObra: 368.64, origen: CYPE, cantidad: (p, m) => (tiene(p, 'fontaneria') ? m.banos : 0) },
  { clave: 'fon-cocina', gremio: 'fontaneria', nombre: 'Red de agua de cocina en PEX', unidad: 'ud', material: 166.09, manoObra: 196.14, origen: CYPE, cantidad: (p, m) => (tiene(p, 'fontaneria') ? m.cocinas : 0) },
  { clave: 'fon-desagues', gremio: 'fontaneria', nombre: 'Red de desagües en PVC', unidad: 'ud', material: 90, manoObra: 180, origen: PROPIO, cantidad: (p, m) => (tiene(p, 'fontaneria') ? m.banos + m.cocinas : 0) },
  { clave: 'fon-sanitarios', gremio: 'fontaneria', nombre: 'Lavabo, inodoro o bidé, con montaje', unidad: 'ud', material: 161.88, manoObra: 33.6, origen: `${CYPE} (un tercio del conjunto)`, cantidad: (p) => (tiene(p, 'bano') ? muebles(p, 'lavabo', 'inodoro', 'bide').length : 0) },
  { clave: 'fon-ducha', gremio: 'fontaneria', nombre: 'Plato de ducha o bañera, grifería y mampara', unidad: 'ud', material: 480, manoObra: 200, origen: PROPIO, cantidad: (p) => (tiene(p, 'bano') ? muebles(p, 'ducha', 'banera').length : 0) },
  { clave: 'aca-suelo', gremio: 'acabados', nombre: 'Suelo laminado con rodapié', unidad: 'm²', material: 20, manoObra: 12, origen: PROPIO, cantidad: (p, m) => (tiene(p, 'suelos') ? m.sueloSeco : 0) },
  { clave: 'aca-pintura', gremio: 'acabados', nombre: 'Pintura de paredes y techos', unidad: 'm²', material: 2, manoObra: 6, origen: PROPIO, cantidad: (p, m) => (tiene(p, 'pintura') ? m.paredSeca + m.suelo : 0) },
  { clave: 'aca-puertas', gremio: 'acabados', nombre: 'Puerta de paso con montaje', unidad: 'ud', material: 190, manoObra: 90, origen: PROPIO, cantidad: (p) => (tiene(p, 'carpinteria') ? huecosFinales(p).filter((h) => h.tipo === 'puerta').length : 0) },
  { clave: 'aca-ventanas', gremio: 'acabados', nombre: 'Ventana con doble acristalamiento', unidad: 'ud', material: 420, manoObra: 120, origen: PROPIO, cantidad: (p) => (tiene(p, 'carpinteria') ? huecosFinales(p).filter((h) => h.tipo === 'ventana').length : 0) },
  { clave: 'aca-cocina', gremio: 'acabados', nombre: 'Muebles de cocina (3,5 m)', unidad: 'ud', material: 905.6, manoObra: 335.45, origen: CYPE, cantidad: (p, m) => (tiene(p, 'cocina') ? m.cocinas : 0) },
  { clave: 'aca-encimera', gremio: 'acabados', nombre: 'Encimera de cuarzo (3,5 m)', unidad: 'ud', material: 323.76, manoObra: 214.35, origen: CYPE, cantidad: (p, m) => (tiene(p, 'cocina') ? m.cocinas : 0) },
];

/**
 * Genera o recalcula las partidas automáticas. Conserva los precios y el
 * «lo hago yo» que haya cambiado el usuario, y nunca toca las partidas manuales.
 */
export function generarPartidas(p: Proyecto): Partida[] {
  const m = resumen(p);
  const auto = PLANTILLAS.flatMap((t): Partida[] => {
    const cantidad = redondear(t.cantidad(p, m), 1);
    if (cantidad <= 0) return [];
    const previa = p.partidas.find((x) => x.clave === t.clave);
    return [previa ? { ...previa, cantidad } : { id: nuevoId(), clave: t.clave, gremio: t.gremio, nombre: t.nombre, unidad: t.unidad, cantidad, material: t.material, manoObra: t.manoObra, hagoYo: false, origenPrecio: t.origen }];
  });
  return [...auto, ...p.partidas.filter((x) => !x.clave)];
}

export const costePartida = (x: Partida) => x.cantidad * (x.material + (x.hagoYo ? 0 : x.manoObra));

export const ofertaSinIva = (o: Oferta, p: Proyecto) => (o.conIva ? o.importe / (1 + p.ivaPct / 100) : o.importe);
/** Un presupuesto aceptado sustituye a la estimación de lo encargado; lo que hace el usuario se mantiene. */
const costeGremio = (p: Proyecto, g: Gremio) => {
  const ps = p.partidas.filter((x) => x.gremio === g), o = p.partidas.length ? p.ofertas?.find((x) => x.gremio === g && x.elegida) : undefined;
  return (o ? ofertaSinIva(o, p) : 0) + ps.filter((x) => !o || x.hagoYo).reduce((s, x) => s + costePartida(x), 0);
};

export function totales(p: Proyecto) {
  const partidas = p.partidas.reduce((s, x) => s + costePartida(x), 0), base = GREMIOS.reduce((s, g) => s + costeGremio(p, g), 0);
  const imprevistos = (base * p.imprevistosPct) / 100;
  const iva = ((base + imprevistos) * p.ivaPct) / 100;
  const ahorro = p.partidas.filter((x) => x.hagoYo).reduce((s, x) => s + x.cantidad * x.manoObra, 0);
  const gastado = p.gastos.reduce((s, g) => s + g.importe, 0);
  const total = base + imprevistos + iva;
  const factor = (1 + p.imprevistosPct / 100) * (1 + p.ivaPct / 100);
  const porGremio = GREMIOS.map((g) => ({
    gremio: g, previsto: costeGremio(p, g) * factor,
    gastado: p.gastos.filter((x) => x.gremio === g).reduce((s, x) => s + x.importe, 0),
  }));
  return { partidas, /** Lo que cambian los presupuestos aceptados. */ ajuste: base - partidas, base, imprevistos, iva, total, ahorro, gastado, porGremio };
}

const nn = (n: number) => redondear(n, 2).toLocaleString('es-ES');
/** Cantidad de envases enteros y su nombre: 213 m en rollos de 100 son 3. */
export function enEnvases(c: Pick<Compra, 'neto' | 'unidadNeta' | 'formato' | 'envase'>) {
  const cantidad = Math.ceil(redondear(c.neto / c.envase, 4));
  return { cantidad, unidad: c.formato ? `${c.formato}${cantidad === 1 ? '' : 's'} de ${nn(c.envase)} ${c.unidadNeta}` : c.unidadNeta };
}
const aCompra = (m: LineaMaterial): Omit<Compra, 'id' | 'comprado'> => {
  const base = { clave: `m:${m.clave}`, nombre: m.nombre, gremio: m.gremio, neto: m.neto, unidadNeta: m.unidadNeta, formato: m.formato, envase: m.envase };
  return { ...base, ...enEnvases(base), precio: m.referencia?.precio ?? null, origenPrecio: m.referencia?.origen ?? '', urlPrecio: m.referencia?.url ?? '', precioPropio: false, detalle: m.detalle, fuente: m.fuente ? { titulo: m.fuente.titulo, url: m.fuente.url } : null };
};

/**
 * Lista de la compra para terminar la obra. Conserva tus precios, tus envases y lo comprado;
 * si ahora hace falta más de algo ya comprado, vuelve a quedar pendiente.
 */
export function generarCompras(p: Proyecto): Compra[] {
  const auto = materialesObra(p).map((m): Compra => {
    const c = aCompra(m), previa = p.compras.find((x) => x.clave === c.clave);
    if (!previa) return { ...c, id: nuevoId(), comprado: false };
    const propio = previa.precioPropio ? { envase: previa.envase, formato: previa.formato, precio: previa.precio, origenPrecio: previa.origenPrecio, urlPrecio: previa.urlPrecio, precioPropio: true } : {};
    const r = { ...c, ...propio }, n = { ...r, ...enEnvases(r) };
    return { ...n, id: previa.id, comprado: previa.comprado && n.cantidad <= previa.cantidad };
  });
  return [...auto, ...p.compras.filter((c) => !c.clave)];
}

/** IVA de los precios de tienda. */
const IVA_TIENDA = 1.21;
export function costeCompras(cs: Compra[]) {
  const con = cs.filter((c) => c.precio !== null);
  return { total: con.reduce((s, c) => s + c.cantidad * c.precio!, 0), pendiente: con.filter((c) => !c.comprado).reduce((s, c) => s + c.cantidad * c.precio!, 0), con: con.length, sin: cs.length - con.length };
}

/**
 * Lleva los precios de la lista al material del presupuesto, sin IVA. Solo cambia una partida
 * si se conoce el precio de TODO su material: a medias daría un total falsamente bajo.
 */
export function llevarPreciosAPartidas(p: Proyecto): { partidas: Partida[]; cambiadas: string[]; faltan: string[] } {
  const lineas = materialesObra(p), grupos = [...new Map(lineas.map((l) => [l.partidas.join(), l.partidas])).values()];
  const nuevo = new Map<string, number>(), faltan: string[] = [];
  for (const g of grupos) {
    const ps = p.partidas.filter((x) => x.clave && g.includes(x.clave) && x.cantidad > 0);
    if (!ps.length) continue;
    const cs = lineas.filter((l) => l.partidas.join() === g.join()).map((l) => p.compras.find((c) => c.clave === `m:${l.clave}`));
    if (cs.some((c) => !c || c.precio === null)) { faltan.push(...cs.filter((c): c is Compra => !!c && c.precio === null).map((c) => c.nombre)); continue; }
    const coste = cs.reduce((s, c) => s + c!.cantidad * c!.precio!, 0) / IVA_TIENDA, previo = ps.reduce((s, x) => s + x.cantidad * x.material, 0);
    // Si un material paga varias partidas, se reparte como estaba repartido.
    for (const x of ps) nuevo.set(x.id, (coste * (previo ? (x.cantidad * x.material) / previo : 1 / ps.length)) / x.cantidad);
  }
  const partidas = p.partidas.map((x) => (nuevo.has(x.id) ? { ...x, material: redondear(nuevo.get(x.id)!), origenPrecio: 'Material según tu lista de la compra' } : x));
  return { partidas, cambiadas: p.partidas.filter((x) => nuevo.has(x.id)).map((x) => x.nombre), faltan };
}

export const euros = (n: number, dec = 0) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' as never }).format(n);

/** Evita que una celda se interprete como fórmula al abrir el CSV en una hoja de cálculo. */
const celda = (v: string | number) => {
  if (typeof v === 'number') return redondear(v).toString().replace('.', ',');
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV con «;» y coma decimal, que es lo que esperan Excel y LibreOffice en español. */
export function presupuestoCSV(p: Proyecto): string {
  const t = totales(p);
  const filas: (string | number)[][] = [
    ['Gremio', 'Partida', 'Unidad', 'Cantidad', 'Material €/ud', 'Mano de obra €/ud', 'Lo hago yo', 'Importe €', 'Origen del precio'],
    ...p.partidas.map((x) => [NOMBRE_GREMIO[x.gremio], x.nombre, x.unidad, x.cantidad, x.material, x.manoObra, x.hagoYo ? 'Sí' : 'No', costePartida(x), x.origenPrecio]),
    [], ['', 'Suma de partidas', '', '', '', '', '', t.partidas], ...(Math.abs(t.ajuste) > 0.005 ? [['', 'Diferencia por presupuestos aceptados', '', '', '', '', '', t.ajuste]] : []), ['', `Imprevistos ${p.imprevistosPct} %`, '', '', '', '', '', t.imprevistos],
    ['', `IVA ${p.ivaPct} %`, '', '', '', '', '', t.iva], ['', 'Total', '', '', '', '', '', t.total],
  ];
  return '\uFEFF' + filas.map((f) => f.map(celda).join(';')).join('\r\n');
}

/** Lista para pedir precio: se puede rellenar en una hoja de cálculo y volver a importar. */
export function comprasCSV(p: Proyecto): string {
  const filas: (string | number)[][] = [
    ['Gremio', 'Material', 'Cantidad', 'Envase', 'Necesitas', 'Unidad', 'Precio con IVA', 'Origen del precio', 'Comprado'],
    ...p.compras.map((c) => [NOMBRE_GREMIO[c.gremio], c.nombre, c.cantidad, c.unidad, c.neto || c.cantidad, c.unidadNeta || c.unidad, c.precio ?? '', c.origenPrecio, c.comprado ? 'Sí' : 'No']),
  ];
  return '\uFEFF' + filas.map((f) => f.map(celda).join(';')).join('\r\n');
}
