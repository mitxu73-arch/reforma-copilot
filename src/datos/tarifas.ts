/** Lee tarifas y presupuestos en CSV (o pegados de una hoja de cálculo) y los empareja con la obra. */
import { palabras, raiz } from '../ia/texto';
import { ErrorArchivo } from './archivos';

/** «1.234,56 €», «1,234.56» o «12.5» → número. */
export function leerNumero(s: string): number | null {
  const t = s.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(t)) return null;
  const c = t.lastIndexOf(','), p = t.lastIndexOf('.'), dec = Math.max(c, p);
  // Un solo separador seguido de tres cifras es de miles: 1.200 → 1200. «0.125» no.
  const miles = dec >= 0 && (c < 0 || p < 0) && /^-?[1-9]\d{0,2}([.,]\d{3})+$/.test(t);
  const n = Number(dec < 0 || miles ? t.replace(/[.,]/g, '') : `${t.slice(0, dec).replace(/[.,]/g, '')}.${t.slice(dec + 1)}`);
  return Number.isFinite(n) ? n : null;
}

/** CSV con comillas. Detecta si separa por tabulador, punto y coma o coma. */
export function leerTabla(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, ''), cuenta = (x: string) => t.split(/\r?\n/, 5).reduce((s, l) => s + l.split(x).length - 1, 0);
  const sep = cuenta('\t') ? '\t' : cuenta(';') ? ';' : ',';
  const filas: string[][] = []; let fila: string[] = [], celda = '', dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (dentro) { if (c !== '"') celda += c; else if (t[i + 1] === '"') { celda += '"'; i++; } else dentro = false; }
    else if (c === '"' && !celda) dentro = true;
    else if (c === sep) { fila.push(celda.trim()); celda = ''; }
    else if (c === '\n') { fila.push(celda.trim()); filas.push(fila); fila = []; celda = ''; }
    else if (c !== '\r') celda += c;
  }
  fila.push(celda.trim()); filas.push(fila);
  return filas.filter((f) => f.some(Boolean)).slice(0, 20_000);
}

export interface Tarifa { nombre: string; precio: number; unidad: string }
const COLUMNA = {
  nombre: /^(material|nombre|descripci|concepto|partida|art[ií]culo|producto|resumen|denominaci)/i,
  precio: /precio|pvp|€|tarifa|importe unit|coste/i, unidad: /^(ud|uds|unidad|u\.?m\.?|envase|medida|formato)/i, no: /origen|total|material €|mano de obra/i,
};

/** Localiza las columnas por su título; sin títulos, usa el texto más largo y el último número. */
export function leerTarifas(texto: string): Tarifa[] {
  const filas = leerTabla(texto), cab = filas.findIndex((f) => f.some((c) => COLUMNA.nombre.test(c)) && f.some((c) => COLUMNA.precio.test(c) && !COLUMNA.no.test(c)));
  let col = { nombre: -1, precio: -1, unidad: -1 }, datos = filas;
  if (cab >= 0) {
    const f = filas[cab]; datos = filas.slice(cab + 1);
    const envase = f.findIndex((c) => /^envase/i.test(c));
    col = { nombre: f.findIndex((c) => COLUMNA.nombre.test(c)), precio: f.findIndex((c) => COLUMNA.precio.test(c) && !COLUMNA.no.test(c)), unidad: envase >= 0 ? envase : f.findIndex((c) => COLUMNA.unidad.test(c)) };
  }
  const r = datos.flatMap((f): Tarifa[] => {
    const esNum = (c: string) => /^[^a-záéíóúñ]*\d[^a-záéíóúñ]*(eur|euros)?$/i.test(c);
    const nombre = col.nombre >= 0 ? f[col.nombre] ?? '' : [...f].filter((c) => !esNum(c)).sort((a, b) => b.length - a.length)[0] ?? '';
    const precio = leerNumero(col.precio >= 0 ? f[col.precio] ?? '' : [...f].reverse().find(esNum) ?? '');
    return nombre && precio !== null && precio > 0 && precio < 1e6 ? [{ nombre: nombre.slice(0, 200), precio, unidad: (col.unidad >= 0 ? f[col.unidad] ?? '' : '').slice(0, 40) }] : [];
  });
  if (!r.length) throw new ErrorArchivo('No encuentro precios. Hace falta una columna con el nombre y otra con el precio, por ejemplo «Material» y «Precio».');
  return r.slice(0, 5000);
}

const normal = (s: string) => palabras(s.replace(/(\d)\s*[x×]\s*(?=\d)/gi, '$1 ').replace(/(\d)(?=(mm|cm|m|kg|l|a|w|ud|uds)\b|mm2|mm²)/gi, '$1 ').replace(/(\d)\.(\d)/g, '$1,$2'));
const RUIDO = new Set('de del la el para con y o en por un una mm m2 mm2 m kg l ud uds cm rollo saco caja barra cubo mas'.split(' '));
const claves = (s: string) => new Set(normal(s).filter((w) => !RUIDO.has(w)).map(raiz));
const cifras = (s: string) => normal(s).filter((w) => /^\d/.test(w));

/** Parecido de 0 a 1. Si el material pide una medida (2,5 mm²) y la tarifa no la tiene, no vale. */
export function parecido(material: string, tarifa: string): number {
  if (material.trim().toLowerCase() === tarifa.trim().toLowerCase()) return 1;
  const medidas = cifras(material), hay = new Set(cifras(tarifa));
  if (medidas.length && !hay.has(medidas[0])) return 0;
  const a = claves(material), b = claves(tarifa);
  if (!a.size || !b.size) return 0;
  const comun = [...a].filter((w) => b.has(w)), texto = comun.filter((w) => !/^\d/.test(w)).length;
  // Sin la palabra principal solo se ofrece como opción: un lavabo no es un grifo de lavabo.
  const tope = b.has([...a][0]) ? 0.99 : 0.4;
  return texto ? Math.min(tope, (2 * comun.length) / (a.size + b.size) + 0.15 * (comun.length / a.size)) : 0;
}

/** Contenido del envase escrito en el nombre: «rollo 100 m» → 100. */
export function envaseEn(t: Tarifa, unidadNeta: string): number | null {
  const u = { m: 'm|metros?|ml', kg: 'kgs?|kilos?', L: 'l|lts?|litros?', 'm²': 'm2|m²', ud: 'uds?|unidades|piezas|pzas?' }[unidadNeta];
  if (!u) return null;
  for (const s of [t.unidad, t.nombre]) {
    const m = [...s.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:${u})(?![a-z0-9²])`, 'gi'))].at(-1), n = m && leerNumero(m[1]);
    if (n) return n;
  }
  return new RegExp(`^(${u})$`, 'i').test(t.unidad.trim()) ? 1 : null;
}

export interface Pareja { id: string; tarifa: number | null; seguro: boolean }
const MINIMO = 0.42;
/** Propone la tarifa más parecida para cada elemento. El usuario siempre lo revisa. */
export function emparejar(items: { id: string; nombre: string }[], ts: Tarifa[]): Pareja[] {
  return items.map((it) => {
    const mejor = ts.map((t, i) => ({ i, p: parecido(it.nombre, t.nombre) })).sort((a, b) => b.p - a.p);
    return mejor[0]?.p >= MINIMO ? { id: it.id, tarifa: mejor[0].i, seguro: mejor[0].p > 0.75 && mejor[0].p - (mejor[1]?.p ?? 0) > 0.02 } : { id: it.id, tarifa: null, seguro: false };
  });
}
