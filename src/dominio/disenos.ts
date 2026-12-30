/** Diseños guardados: probar estilos y distribuciones sin perder el que ya gusta. */
import { estiloDe } from './estilos';
import { nuevoId, type DisenoGuardado, type Mueble, type Proyecto } from './tipos';

export const MAX_DISENOS = 6;
const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const estancias = (p: Proyecto) => p.estancias.map((e) => ({ id: e.id, suelo: e.suelo, colorPared: e.colorPared }));

export function guardarDiseno(p: Proyecto, nombre?: string, mini?: string): DisenoGuardado | null {
  const lista = (p.disenos ??= []); if (lista.length >= MAX_DISENOS) return null;
  const base = nombre?.trim().slice(0, 40) || estiloDe(p).nombre; let n = base; for (let i = 2; lista.some((d) => d.nombre === n); i++) n = `${base} ${i}`;
  const d: DisenoGuardado = { id: nuevoId(), nombre: n, fecha: new Date().toISOString(), estilo: estiloDe(p).id, estancias: estancias(p), muebles: copia(p.muebles), ...(mini ? { mini } : {}) };
  lista.push(d); return d;
}
/** Vuelve a un diseño guardado. Las paredes, los enchufes y las tuberías no cambian. */
export function ponerDiseno(p: Proyecto, id: string): boolean {
  const d = p.disenos?.find((x) => x.id === id); if (!d) return false;
  const antes = new Map(p.muebles.map((m) => [m.id, m])); p.estilo = d.estilo;
  // Lo que el usuario ha apuntado de cada mueble (precio, ya lo tengo) no se pierde.
  p.muebles = copia(d.muebles).map((m) => { const a = antes.get(m.id); return a ? { ...m, ...(a.precio !== undefined && { precio: a.precio }), ...(a.tengo !== undefined && { tengo: a.tengo }) } : m; });
  for (const e of p.estancias) { const x = d.estancias.find((y) => y.id === e.id); if (x) { e.suelo = x.suelo; e.colorPared = x.colorPared; } }
  return true;
}
const forma = (ms: Mueble[]) => JSON.stringify(ms.map((m) => [m.id, m.tipo, m.x, m.y, m.ancho, m.fondo, m.alto, m.rot, m.color ?? '', m.modelo ?? '', m.partes ?? '', m.acabados ?? '', m.z ?? '']));
/** El diseño guardado que coincide con lo que se ve ahora, si hay alguno. */
export const disenoActual = (p: Proyecto) => p.disenos?.find((d) => d.estilo === estiloDe(p).id && forma(d.muebles) === forma(p.muebles) && d.estancias.every((x) => { const e = p.estancias.find((y) => y.id === x.id); return !e || (e.suelo === x.suelo && e.colorPared === x.colorPared); }));
