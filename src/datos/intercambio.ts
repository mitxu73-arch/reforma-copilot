/** Exportar e importar un proyecto completo en un único JSON autocontenido. */
import { z } from 'zod';
import { esquemaDocumento, esquemaMensaje, esquemaProyecto, nuevoId, VERSION_ESQUEMA, type Proyecto } from '../dominio/tipos';
import { codigo, EN_CLAUDE, usar } from '../claude/plataforma';
import { bd } from './bd';

const FORMATO = 'reforma-copilot';
const TIPOS_BLOB = /^(image\/(png|jpeg|webp|gif)|application\/pdf|text\/(plain|markdown|csv))$/;

const esquemaArchivo = z.object({
  formato: z.literal(FORMATO), version: z.number().int(), exportado: z.string(),
  proyecto: esquemaProyecto,
  documentos: z.array(esquemaDocumento).default([]), mensajes: z.array(esquemaMensaje).default([]),
  archivos: z.array(z.object({ id: z.string().min(1).max(80), tipo: z.string().regex(TIPOS_BLOB), base64: z.string() })).default([]),
});

const aBase64 = (b: ArrayBuffer) => {
  const u = new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const deBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;

/** Los ajustes de IA (dirección y clave) no se incluyen nunca en la exportación. */
export async function exportarProyecto(p: Proyecto): Promise<string> {
  if (EN_CLAUDE) await (await import('../claude/nube')).traerArchivosDe(p.id);
  const db = await bd();
  const [documentos, mensajes, blobs] = await Promise.all([
    db.getAllFromIndex('documentos', 'proyecto', p.id), db.getAllFromIndex('mensajes', 'proyecto', p.id), db.getAllFromIndex('blobs', 'proyecto', p.id),
  ]);
  // Los archivos que ya no usa nadie (p. ej. un plano sustituido) no se exportan.
  const enUso = new Set([p.fondo?.blobId, ...p.fotos.map((f) => f.blobId), ...documentos.map((d) => d.blobId)]);
  return JSON.stringify({
    formato: FORMATO, version: VERSION_ESQUEMA, exportado: new Date().toISOString(), proyecto: p, documentos, mensajes,
    archivos: blobs.filter((b) => enUso.has(b.id)).map((b) => ({ id: b.id, tipo: b.tipo, base64: aBase64(b.datos) })),
  });
}

export class ErrorImportacion extends Error {}

/** Valida e importa como proyecto NUEVO: nunca sobrescribe uno existente. */
export async function importarProyecto(json: string): Promise<Proyecto> {
  let crudo: unknown;
  try { crudo = JSON.parse(json); } catch { throw new ErrorImportacion('El archivo no es un JSON válido. Puede estar incompleto: vuelve a exportarlo.'); }
  const cab = crudo as { formato?: unknown; version?: unknown } | null;
  if (cab?.formato !== FORMATO) throw new ErrorImportacion('Este JSON no es un proyecto de ReformaCopilot.');
  if (typeof cab.version === 'number' && cab.version > VERSION_ESQUEMA) throw new ErrorImportacion('El archivo se creó con una versión más nueva de la app. Actualízala e inténtalo de nuevo.');
  const r = esquemaArchivo.safeParse(crudo);
  if (!r.success) {
    const e = r.error.issues[0];
    throw new ErrorImportacion(`El archivo tiene datos no válidos en «${e.path.join('.')}». No se ha importado nada.`);
  }
  const { proyecto, documentos, mensajes, archivos } = r.data;
  const id = nuevoId(), nuevos = new Map(archivos.map((a) => [a.id, nuevoId()]));
  const blob = (x: string | null) => (x ? (nuevos.get(x) ?? null) : null);
  let buffers: ArrayBuffer[];
  try { buffers = archivos.map((a) => deBase64(a.base64)); } catch { throw new ErrorImportacion('Hay una imagen o documento dañado dentro del archivo. No se ha importado nada.'); }

  const fondoId = blob(proyecto.fondo?.blobId ?? null);
  const p: Proyecto = {
    ...proyecto, id, revision: 1,
    fondo: proyecto.fondo && fondoId ? { ...proyecto.fondo, blobId: fondoId } : null,
    fotos: proyecto.fotos.flatMap((f) => { const b = blob(f.blobId); return b ? [{ ...f, blobId: b }] : []; }),
  };
  const tx = (await bd()).transaction(['proyectos', 'documentos', 'mensajes', 'blobs'], 'readwrite');
  void tx.objectStore('proyectos').put(p);
  archivos.forEach((a, i) => void tx.objectStore('blobs').put({ id: nuevos.get(a.id)!, proyectoId: id, tipo: a.tipo, datos: buffers[i] }));
  for (const d of documentos) void tx.objectStore('documentos').put({ ...d, id: nuevoId(), proyectoId: id, blobId: blob(d.blobId) });
  for (const m of mensajes) void tx.objectStore('mensajes').put({ ...m, id: nuevoId(), proyectoId: id });
  await tx.done;
  return p;
}

export const nombreArchivo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'reforma';

/** Descarga en navegador; en Android usa el menú de compartir si está disponible. */
export async function entregarArchivo(nombre: string, contenido: Blob) {
  if (EN_CLAUDE) {
    const { useAlmacen } = await import('./almacen'), d = await usar('downloads');
    try { if (!d) throw { code: 'unavailable' }; await d.save({ filename: nombre, data: contenido }); useAlmacen.getState().avisar(`«${nombre}» guardado.`); } catch (e) {
      if (codigo(e) === 'declined') throw new DOMException('Cancelado', 'AbortError');
      if (!['host_unavailable', 'unavailable', 'not_granted'].includes(codigo(e))) throw e;
      useAlmacen.getState().avisar('Desde aquí no se pueden guardar archivos. Abre esta página en el navegador, en claude.ai, y prueba otra vez.', 'error');
      throw new DOMException('No disponible', 'AbortError');
    }
    return;
  }
  const nativo = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
  if (nativo) {
    const f = new File([contenido], nombre, { type: contenido.type });
    if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: nombre }); return; }
    const { guardarNativo } = await import('./nativo');
    await guardarNativo(nombre, contenido);
    return;
  }
  const url = URL.createObjectURL(contenido);
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
