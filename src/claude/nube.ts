/**
 * Copia de los proyectos en la cuenta de Claude de quien usa la página.
 *
 * La app sigue trabajando con IndexedDB, pero dentro de Claude ese almacén puede borrarse. Aquí se copia cada
 * registro a la zona privada de esa persona y se recupera al abrir. Los borrados dejan una marca: que falte un
 * registro nunca se interpreta como un borrado, para no perder datos por un fallo de lectura.
 */
import { create } from 'zustand';
import { useAlmacen } from '../datos/almacen';
import { bd } from '../datos/bd';
import { nuevoId, type Documento, type Mensaje, type Proyecto } from '../dominio/tipos';
import { codigo, usar, type Coleccion } from './plataforma';

export const useNube = create<{ fase: 'buscando' | 'guardando' | 'ok' | 'local' | 'error'; detalle: string }>(() => ({ fase: 'buscando', detalle: '' }));
const estado = (fase: ReturnType<typeof useNube.getState>['fase'], detalle = '') => useNube.setState({ fase, detalle });

type Clase = 'proyecto' | 'mensajes' | 'documento' | 'archivo';
/** Lo último que se sabe igual en los dos sitios. `local` identifica el estado de aquí; `falta`, un archivo aún sin bajar. */
interface Marca { rev: string; local: string; proyecto: string; activo?: string; tipo?: string; falta?: boolean }
interface Registro { clase: Clase; clave: string; proyecto: string; rev: string; borrado?: boolean; n?: number; t?: string; activo?: string; tipo?: string; local?: string }

const TROZO = 180_000;
const idDe = (c: Clase, k: string) => `${c}~${k}`;

export async function comprimir(s: string): Promise<string> {
  const b = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let r = '';
  for (let i = 0; i < b.length; i += 0x8000) r += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(r);
}
export async function descomprimir(s: string): Promise<string> {
  return new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

let registros: Coleccion | null = null, partes: Coleccion | null = null, activos: Awaited<ReturnType<typeof usar<'assets'>>> = null;
let bajado = false, cola: Promise<unknown> = Promise.resolve(), reloj: ReturnType<typeof setTimeout> | undefined, fallos = 0;
const enSerie = <T,>(f: () => Promise<T>): Promise<T> => { const r = cola.then(f); cola = r.catch(() => {}); return r; };

const leerMarcas = async () => ((await (await bd()).get('ajustes', 'nube')) ?? {}) as Record<string, Marca>;
const ponerMarca = async (id: string, m: Marca | null) => {
  const tx = (await bd()).transaction('ajustes', 'readwrite'), t = ((await tx.store.get('nube')) ?? {}) as Record<string, Marca>;
  if (m) t[id] = m; else delete t[id];
  await tx.store.put(t, 'nube'); await tx.done;
};
const firma = (ms: Mensaje[]) => `${ms.length}:${ms.map((m) => m.id).sort().join().slice(0, 4000)}`;

async function subirTexto(id: string, base: Omit<Registro, 'rev' | 'n' | 't'>, valor: unknown, previo?: Registro): Promise<string> {
  const rev = nuevoId(), t = await comprimir(JSON.stringify(valor)), n = Math.ceil(t.length / TROZO);
  if (n > 1) for (let i = 0; i < n; i++) await partes!.doc(`${id}~${rev}~${i}`).set({ t: t.slice(i * TROZO, (i + 1) * TROZO) });
  // El índice se escribe al final: si algo falla antes, sigue valiendo la copia anterior.
  await registros!.doc(id).set({ ...base, rev, n, ...(n > 1 ? {} : { t }) });
  await quitarPartes(id, previo);
  return rev;
}
const quitarPartes = async (id: string, r?: Registro) => { if (r?.n && r.n > 1) for (let i = 0; i < r.n; i++) await partes!.doc(`${id}~${r.rev}~${i}`).delete().catch(() => {}); };
async function bajarTexto(id: string, r: Registro): Promise<unknown> {
  let t = r.t ?? '';
  if (!r.t) for (let i = 0; i < (r.n ?? 0); i++) { const s = await partes!.doc(`${id}~${r.rev}~${i}`).get(); if (!s.exists) throw new Error(`Falta una parte de ${id}`); t += String(s.data()!.t); }
  return JSON.parse(await descomprimir(t));
}
const leerRegistro = async (id: string) => { const s = await registros!.doc(id).get(); return s.exists ? (s.data() as unknown as Registro) : undefined; };

/** Lo que hay aquí, con una firma que cambia cuando cambia el contenido. */
async function inventario() {
  const db = await bd(), r = new Map<string, { clase: Clase; clave: string; proyecto: string; local: string }>();
  const ps = await db.getAll('proyectos');
  for (const p of ps) {
    r.set(idDe('proyecto', p.id), { clase: 'proyecto', clave: p.id, proyecto: p.id, local: String(p.revision) });
    const ms = await db.getAllFromIndex('mensajes', 'proyecto', p.id);
    if (ms.length) r.set(idDe('mensajes', p.id), { clase: 'mensajes', clave: p.id, proyecto: p.id, local: firma(ms) });
    for (const k of await db.getAllKeysFromIndex('documentos', 'proyecto', p.id)) r.set(idDe('documento', k), { clase: 'documento', clave: k, proyecto: p.id, local: '1' });
    for (const k of await db.getAllKeysFromIndex('blobs', 'proyecto', p.id)) r.set(idDe('archivo', k), { clase: 'archivo', clave: k, proyecto: p.id, local: '1' });
  }
  return r;
}

/** Trae a este navegador lo que haya cambiado en la cuenta. Devuelve los proyectos cambiados. */
async function bajar(): Promise<Set<string>> {
  const q = await registros!.get();
  if (q.metadata.fromCache) throw Object.assign(new Error('Sin respuesta de la cuenta'), { code: 'unavailable' });
  const db = await bd(), marcas = await leerMarcas(), aqui = await inventario(), cambiados = new Set<string>();
  const lista = q.docs.map((d) => ({ id: d.id, r: d.data() as unknown as Registro })).filter((x) => x.r?.clase && marcas[x.id]?.rev !== x.r.rev);
  // El proyecto va el último: cuando aparece en la lista, sus documentos y mensajes ya están.
  const orden: Clase[] = ['archivo', 'documento', 'mensajes', 'proyecto'];
  for (const { id, r } of lista.sort((a, b) => orden.indexOf(a.r.clase) - orden.indexOf(b.r.clase))) {
    const local = aqui.get(id), marca = marcas[id], tocado = !!local && local.local !== marca?.local;
    if (r.borrado) {
      if (!local || (r.clase === 'proyecto' && tocado)) { if (!local) await ponerMarca(id, null); continue; }
      if (r.clase === 'archivo') await db.delete('blobs', r.clave); else if (r.clase === 'documento') await db.delete('documentos', r.clave); else if (r.clase === 'proyecto') await db.delete('proyectos', r.clave);
      else for (const k of await db.getAllKeysFromIndex('mensajes', 'proyecto', r.clave)) await db.delete('mensajes', k);
      await ponerMarca(id, null); cambiados.add(r.proyecto); continue;
    }
    const nueva: Marca = { rev: r.rev, local: r.local ?? '1', proyecto: r.proyecto };
    if (r.clase === 'archivo') { await ponerMarca(id, { ...nueva, activo: r.activo, tipo: r.tipo, falta: !local }); continue; }
    if (r.clase === 'proyecto') {
      if (tocado) await apartarCopia(r.clave);
      const p = (await bajarTexto(id, r)) as Proyecto; await db.put('proyectos', p); nueva.local = String(p.revision);
    } else if (r.clase === 'documento') await db.put('documentos', (await bajarTexto(id, r)) as Documento);
    else {
      for (const m of (await bajarTexto(id, r)) as Mensaje[]) await db.put('mensajes', m);
      const ms = await db.getAllFromIndex('mensajes', 'proyecto', r.clave); nueva.local = tocado ? '' : firma(ms);
    }
    await ponerMarca(id, nueva); cambiados.add(r.proyecto);
  }
  return cambiados;
}

/** Hay cambios aquí y en la cuenta: lo de aquí se conserva como proyecto aparte. */
async function apartarCopia(id: string) {
  const p = await (await bd()).get('proyectos', id);
  if (!p) return;
  const { exportarProyecto, importarProyecto } = await import('../datos/intercambio');
  await importarProyecto(await exportarProyecto({ ...p, nombre: `${p.nombre} (copia)`.slice(0, 400) }));
  useAlmacen.getState().avisar(`«${p.nombre}» también se había cambiado en otro dispositivo. Lo que tenías aquí queda como «${p.nombre} (copia)».`, 'error');
}

/** Sube lo que haya cambiado aquí. */
async function subir() {
  const db = await bd(), aqui = await inventario(), marcas = await leerMarcas();
  let omitidos = '';
  for (const [id, x] of aqui) {
    const m = marcas[id];
    if (m?.local === x.local) continue;
    if (x.clase === 'archivo') {
      const b = await db.get('blobs', x.clave);
      if (!b) continue;
      if (!activos) { omitidos = 'Las fotos y los archivos solo quedan en este navegador.'; continue; }
      try {
        const { id: activo } = await activos.upload(new Blob([b.datos], { type: b.tipo })), rev = nuevoId();
        await registros!.doc(id).set({ clase: x.clase, clave: x.clave, proyecto: x.proyecto, rev, activo, tipo: b.tipo });
        await ponerMarca(id, { rev, local: '1', proyecto: x.proyecto, activo, tipo: b.tipo });
      } catch (e) {
        if (!['too_large', 'unsupported_type', 'quota_or_state', 'invalid_request'].includes(codigo(e))) throw e;
        await ponerMarca(id, { rev: '', local: '1', proyecto: x.proyecto, tipo: 'omitido' });
      }
      continue;
    }
    const previo = await leerRegistro(id);
    // Alguien ha escrito desde otro dispositivo: primero se baja, y ahí se resuelve.
    if (previo && !previo.borrado && previo.rev !== m?.rev) { bajado = false; throw Object.assign(new Error('Cambiado en otro dispositivo'), { code: 'cambiado' }); }
    const valor = x.clase === 'proyecto' ? await db.get('proyectos', x.clave) : x.clase === 'documento' ? await db.get('documentos', x.clave) : await db.getAllFromIndex('mensajes', 'proyecto', x.clave);
    if (!valor) continue;
    const local = x.clase === 'proyecto' ? String((valor as Proyecto).revision) : x.clase === 'mensajes' ? firma(valor as Mensaje[]) : '1';
    const rev = await subirTexto(id, { clase: x.clase, clave: x.clave, proyecto: x.proyecto, local }, valor, previo);
    await ponerMarca(id, { rev, local, proyecto: x.proyecto });
  }
  for (const [id, m] of Object.entries(marcas)) {
    if (aqui.has(id) || (m.falta && aqui.has(idDe('proyecto', m.proyecto)))) continue;
    const previo = await leerRegistro(id), [clase, clave] = id.split('~') as [Clase, string];
    if (previo && !previo.borrado) { await registros!.doc(id).set({ clase, clave, proyecto: m.proyecto, rev: nuevoId(), borrado: true }); await quitarPartes(id, previo); }
    if (m.activo) await activos?.delete(m.activo).catch(() => {});
    await ponerMarca(id, null);
  }
  return omitidos || (Object.values(await leerMarcas()).some((m) => m.tipo === 'omitido') ? 'Hay archivos que no caben en tu cuenta y solo quedan en este navegador.' : '');
}

async function ciclo() {
  if (!registros) return;
  try {
    let cambiados = new Set<string>();
    if (!bajado) { cambiados = await bajar(); bajado = true; }
    if (cambiados.size) await refrescar(cambiados);
    estado('guardando');
    const omitidos = await subir();
    fallos = 0; estado('ok', omitidos);
  } catch (e) {
    const c = codigo(e); console.error('Nube:', e);
    if (c === 'cambiado' && fallos++ < 3) { programar(200); return; }
    const texto = c === 'quota_exceeded' ? 'Tu cuenta no tiene más espacio para esta app. Borra fotos o proyectos.' : 'Los últimos cambios aún no están en tu cuenta.';
    estado('error', texto);
    // Reintentos cada vez más espaciados y con límite; cualquier cambio posterior vuelve a intentarlo.
    if (['unavailable', 'resource_exhausted', 'store_unavailable', 'rate_limited', 'upstream_error'].includes(c) && fallos++ < 5) programar(5000 * 2 ** fallos);
  }
}
const programar = (ms = 2500) => { clearTimeout(reloj); reloj = setTimeout(() => void enSerie(ciclo), ms); };
export const reintentar = () => { fallos = 0; clearTimeout(reloj); return enSerie(ciclo); };

async function refrescar(cambiados: Set<string>) {
  const g = useAlmacen.getState();
  if (!g.listo) return;
  useAlmacen.setState({ proyectos: await (await bd()).getAll('proyectos') });
  if (g.proyecto && cambiados.has(g.proyecto.id) && g.guardado === 'ok' && (await (await bd()).get('proyectos', g.proyecto.id))) await g.abrir(g.proyecto.id);
}

const bajando = new Map<string, Promise<void>>();
/** Baja un archivo guardado en la cuenta si aún no está aquí. */
export function traerArchivo(clave: string): Promise<void> {
  const previo = bajando.get(clave);
  if (previo) return previo;
  const t = (async () => {
    const id = idDe('archivo', clave), m = (await leerMarcas())[id];
    if (!m?.falta || !m.activo) return;
    const r = await fetch(`/_blob/${m.activo}`);
    if (!r.ok) throw new Error(`Archivo no disponible (${r.status})`);
    await (await bd()).put('blobs', { id: clave, proyectoId: m.proyecto, tipo: m.tipo ?? 'image/jpeg', datos: await r.arrayBuffer() });
    await ponerMarca(id, { ...m, falta: false });
  })().finally(() => bajando.delete(clave));
  bajando.set(clave, t); return t;
}
/** Antes de exportar hacen falta todos los archivos del proyecto. */
export async function traerArchivosDe(proyecto: string) {
  for (const [id, m] of Object.entries(await leerMarcas())) if (m.falta && m.proyecto === proyecto) await traerArchivo(id.split('~')[1]);
}

/** Conecta con la cuenta. Espera como mucho `espera` ms; si tarda más, sigue en segundo plano. */
export async function iniciarNube(espera = 9000) {
  const conectar = (async () => {
    const [db, user, a] = await Promise.all([usar('db'), usar('user'), usar('assets')]), uid = await user?.id().catch(() => null);
    if (!db || !uid) { estado('local', 'No he podido conectar con tu cuenta: los cambios solo quedan en este navegador. Exporta una copia.'); return; }
    registros = db.collection(`data/users/${uid}`); partes = db.collection(`data/users/${uid}/partes/t`); activos = a;
    await enSerie(ciclo);
  })();
  useAlmacen.subscribe((s, a) => { if (registros && (s.mensajes !== a.mensajes || s.documentos !== a.documentos || s.proyectos !== a.proyectos || (s.guardado === 'ok' && a.guardado !== 'ok'))) { estado('guardando'); programar(); } });
  addEventListener('online', () => void reintentar());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && useNube.getState().fase !== 'ok') void useAlmacen.getState().guardarAhora().then(reintentar); });
  await Promise.race([conectar, new Promise((r) => setTimeout(r, espera))]);
}
