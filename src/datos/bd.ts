/** Acceso a IndexedDB. Todo queda en el dispositivo. */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Documento, Mensaje, Proyecto } from '../dominio/tipos';
import { EN_CLAUDE } from '../claude/plataforma';

export interface BlobGuardado { id: string; proyectoId: string; tipo: string; datos: ArrayBuffer }
interface Esquema extends DBSchema {
  proyectos: { key: string; value: Proyecto };
  blobs: { key: string; value: BlobGuardado; indexes: { proyecto: string } };
  documentos: { key: string; value: Documento; indexes: { proyecto: string } };
  mensajes: { key: string; value: Mensaje; indexes: { proyecto: string } };
  ajustes: { key: string; value: unknown };
}

let conexion: Promise<IDBPDatabase<Esquema>> | null = null;
export const bd = () =>
  (conexion ??= openDB<Esquema>('reforma-copilot', 1, {
    upgrade(db) {
      db.createObjectStore('proyectos', { keyPath: 'id' });
      for (const s of ['blobs', 'documentos', 'mensajes'] as const) db.createObjectStore(s, { keyPath: 'id' }).createIndex('proyecto', 'proyectoId');
      db.createObjectStore('ajustes');
    },
    terminated() { conexion = null; },
  }).catch((e) => { conexion = null; throw e; }));

export class ConflictoRevision extends Error {
  constructor() { super('El proyecto se ha modificado en otra pestaña.'); }
}

/** Guarda solo si nadie ha guardado una revisión más nueva (p. ej. otra pestaña). */
export async function guardarProyecto(p: Proyecto, revisionBase: number): Promise<number> {
  const tx = (await bd()).transaction('proyectos', 'readwrite');
  const previo = await tx.store.get(p.id);
  if (previo && previo.revision !== revisionBase) { await tx.done; throw new ConflictoRevision(); }
  const revision = revisionBase + 1;
  await tx.store.put({ ...p, revision });
  await tx.done;
  return revision;
}

export async function guardarBlob(proyectoId: string, id: string, b: Blob) {
  // Se guarda como ArrayBuffer: es más fiable que Blob en algunos navegadores móviles.
  await (await bd()).put('blobs', { id, proyectoId, tipo: b.type, datos: await b.arrayBuffer() });
}
export async function leerBlob(id: string): Promise<Blob | null> {
  let r = await (await bd()).get('blobs', id);
  // Dentro de Claude, el archivo puede estar solo en la cuenta.
  if (!r && EN_CLAUDE) { await (await import('../claude/nube')).traerArchivo(id); r = await (await bd()).get('blobs', id); }
  return r ? new Blob([r.datos], { type: r.tipo }) : null;
}

export async function borrarProyecto(id: string) {
  const tx = (await bd()).transaction(['proyectos', 'blobs', 'documentos', 'mensajes'], 'readwrite');
  await tx.objectStore('proyectos').delete(id);
  for (const s of ['blobs', 'documentos', 'mensajes'] as const)
    for (const k of await tx.objectStore(s).index('proyecto').getAllKeys(id)) await tx.objectStore(s).delete(k);
  await tx.done;
}
