import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DATOS_NUEVO, proyectoEjemplo } from '../dominio/plantillas';
import { bd, borrarProyecto, ConflictoRevision, guardarBlob, guardarProyecto, leerBlob } from './bd';
import { exportarProyecto, importarProyecto } from './intercambio';

const memoria = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
vi.stubGlobal('localStorage', memoria()); vi.stubGlobal('sessionStorage', memoria());

describe('exportar e importar', () => {
  it('conserva el proyecto, el plano, las fotos y los documentos', async () => {
    const p = proyectoEjemplo(DATOS_NUEVO);
    await guardarBlob(p.id, 'b1', new Blob([new Uint8Array([1, 2, 250])], { type: 'image/png' }));
    p.fondo = { blobId: 'b1', anchoPx: 100, altoPx: 50, x: 0, y: 0, metrosPorPx: 0.1, opacidad: 0.5, calibrado: true };
    await (await bd()).put('documentos', { id: 'd', proyectoId: p.id, nombre: 'n', tipo: 'nota', fecha: '', blobId: null, paginas: null, fragmentos: [{ id: 'f', texto: 'hola', seccion: 's', pagina: null }] });
    const json = await exportarProyecto(p), q = await importarProyecto(json);
    expect(q.id).not.toBe(p.id);
    expect({ ...q, id: 0, revision: 0, fondo: null }).toEqual({ ...p, id: 0, revision: 0, fondo: null });
    expect([...new Uint8Array(await (await leerBlob(q.fondo!.blobId))!.arrayBuffer())]).toEqual([1, 2, 250]);
    expect(await (await bd()).getAllFromIndex('documentos', 'proyecto', q.id)).toHaveLength(1);
  });
  it('no incluye la clave de IA', async () => { await (await bd()).put('ajustes', 'sk-secreta', 'clave'); expect(await exportarProyecto(proyectoEjemplo(DATOS_NUEVO))).not.toContain('sk-secreta'); });
  it.each([['{', 'JSON válido'], ['{}', 'no es un proyecto'], ['{"formato":"reforma-copilot","version":99}', 'más nueva'], ['{"formato":"reforma-copilot","version":1,"exportado":"","proyecto":{}}', 'no válidos']])('rechaza %s', async (j, m) => { await expect(importarProyecto(j)).rejects.toThrow(m); });
  it('rechaza archivos incrustados con tipo peligroso', async () => {
    const o = JSON.parse(await exportarProyecto(proyectoEjemplo(DATOS_NUEVO))); o.archivos = [{ id: 'x', tipo: 'text/html', base64: '' }];
    await expect(importarProyecto(JSON.stringify(o))).rejects.toThrow('no válidos');
  });
});

describe('guardado', () => {
  it('detecta que otra pestaña ha guardado antes', async () => { const p = proyectoEjemplo(DATOS_NUEVO); const r = await guardarProyecto(p, 0); await guardarProyecto(p, r); await expect(guardarProyecto(p, r)).rejects.toBeInstanceOf(ConflictoRevision); });
  it('al borrar no deja restos', async () => { const p = proyectoEjemplo(DATOS_NUEVO); await guardarProyecto(p, 0); await guardarBlob(p.id, 'zz', new Blob(['a'])); await borrarProyecto(p.id); expect(await leerBlob('zz')).toBeNull(); });
});

describe('historial', () => {
  let s: typeof import('./almacen').useAlmacen;
  beforeEach(async () => { s = (await import('./almacen')).useAlmacen; await s.getState().crear(proyectoEjemplo(DATOS_NUEVO)); });
  it('deshace, rehace y sigue pudiendo guardar', async () => {
    s.getState().editar((p) => { p.nombre = 'Uno'; }); await s.getState().guardarAhora();
    s.getState().deshacer(); expect(s.getState().proyecto!.nombre).toBe('Mi reforma'); await s.getState().guardarAhora(); expect(s.getState().guardado).toBe('ok');
    s.getState().rehacer(); await s.getState().guardarAhora(); expect(s.getState().guardado).toBe('ok');
    expect((await (await bd()).get('proyectos', s.getState().proyecto!.id))!.nombre).toBe('Uno');
  });
  it('agrupa la escritura en un solo paso', () => { for (const n of ['a', 'ab', 'abc']) s.getState().editar((p) => { p.nombre = n; }, 'nombre'); expect(s.getState().pasado).toHaveLength(1); });
});
